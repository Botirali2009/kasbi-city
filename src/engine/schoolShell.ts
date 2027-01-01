import * as THREE from 'three';
import type { QualityPreset } from '../types/scene';
import { buildArchitecturalDetails, type ArchDetailsHandle } from '../world/archDetails';
import { buildAssemblyHall, type AssemblyHallHandle } from '../world/assemblyHall';
import { buildBasketballPhysics, type BasketballCourtHandle } from '../world/basketballPhysics';
import { buildClassroomFurniture, type Stage2ModuleHandle } from '../world/classroomFurniture';
import { buildComputerLabStations } from '../world/computerLab';
import { buildCorridorFurniture, type CorridorFurnitureHandle } from '../world/corridorFurniture';
import { buildElevatorSystem, type ElevatorHandle } from '../world/elevator';
import { buildInteractiveWindows, type InteractiveWindowsHandle } from '../world/interactiveWindows';
import { buildLibraryInterior, type LibraryHandle } from '../world/library';
import { buildRestroomFixtures, type RestroomsHandle } from '../world/restrooms';
import { buildStreetAndYard, type StreetYardHandle } from '../world/streetAndYard';
import { buildTeacherAndBoards, type TeacherBoardsHandle } from '../world/teacherAndBoards';
import { buildExteriorDynamic, buildExteriorStatic } from './exteriorBuilder';
import { GeometryBuilder } from './geometryBuilder';
import { InteractableManager } from './interactables';
import { buildMainBuilding, buildRoomPlateAtlas, buildSideBlocks } from './interiorBuilder';
import type { MaterialLibrary } from './materials';
import type { SceneOptimizer, ZoneCullingTargets } from './optimizer';

export interface SchoolShellOptions {
  matLib: MaterialLibrary;
  quality: QualityPreset;
  maxAniso: number;
  elevator: Parameters<typeof buildElevatorSystem>[2];
  basketball: Parameters<typeof buildBasketballPhysics>[1];
  /** The story adds and adjusts geometry: before anything is built, and just before it is turned into meshes. */
  onBuilder?: (gb: GeometryBuilder) => void;
  onBuilt?: (gb: GeometryBuilder) => void;
}

/** The school building with its furniture and yard: everything that is the same in the open game and in the story. */
export interface SchoolShell {
  gb: GeometryBuilder;
  staticMeshes: THREE.Mesh[];
  archDetails: ArchDetailsHandle;
  classroomFurn: Stage2ModuleHandle;
  teacherBoards: TeacherBoardsHandle;
  computerLabs: Stage2ModuleHandle;
  corridorFurn: CorridorFurnitureHandle;
  restrooms: RestroomsHandle;
  library: LibraryHandle;
  assemblyHall: AssemblyHallHandle;
  windows: InteractiveWindowsHandle;
  exterior: ReturnType<typeof buildExteriorDynamic>;
  streetYard: StreetYardHandle;
  elevator: ElevatorHandle;
  basketball: BasketballCourtHandle;
  interactables: InteractableManager;
  zoneTargets: ZoneCullingTargets;
  disposables: Array<{ dispose(): void }>;
}

export function buildSchoolShell(scene: THREE.Scene, o: SchoolShellOptions): SchoolShell {
  const { quality, maxAniso } = o;
  const mats = o.matLib.mats;

  // how long each part takes to build (read by the load-time check)
  let t0 = performance.now();
  const took = (what: string) => {
    const t = performance.now();
    performance.measure(`kc:${what}`, { start: t0, end: t });
    t0 = t;
  };
  const gb = new GeometryBuilder();
  o.onBuilder?.(gb);
  buildMainBuilding(gb);
  took('buildMainBuilding');
  buildSideBlocks(gb);
  took('buildSideBlocks');
  buildExteriorStatic(gb);
  took('buildExteriorStatic');
  o.onBuilt?.(gb);
  const plateTex = buildRoomPlateAtlas(gb, mats, maxAniso);
  took('buildRoomPlateAtlas');
  const staticMeshes = gb.buildMeshes(scene, mats);
  took('gb.buildMeshes');

  const archDetails = buildArchitecturalDetails(gb, mats, quality);
  took('buildArchitecturalDetails');
  scene.add(archDetails.group);

  // High-detail instanced interior furniture, equipment, corridors, restrooms, library & assembly hall
  const classroomFurn = buildClassroomFurniture(gb, mats, quality);
  took('buildClassroomFurniture');
  const teacherBoards = buildTeacherAndBoards(gb, mats, quality);
  took('buildTeacherAndBoards');
  const computerLabs = buildComputerLabStations(gb, mats, quality);
  took('buildComputerLabStations');
  const corridorFurn = buildCorridorFurniture(gb, mats, quality);
  took('buildCorridorFurniture');
  const restrooms = buildRestroomFixtures(gb, mats, quality);
  took('buildRestroomFixtures');
  const library = buildLibraryInterior(gb, mats, quality);
  took('buildLibraryInterior');
  const assemblyHall = buildAssemblyHall(gb, mats, quality);
  took('buildAssemblyHall');
  scene.add(teacherBoards.group);
  scene.add(assemblyHall.group);
  for (const m of [classroomFurn, computerLabs, corridorFurn, restrooms, library]) scene.add(m.group);

  const windows = buildInteractiveWindows(gb.openableWindows, mats);
  took('buildInteractiveWindows');
  scene.add(windows.group);

  const exterior = buildExteriorDynamic(scene, gb, mats, maxAniso);
  took('buildExteriorDynamic');
  const streetYard = buildStreetAndYard(gb, mats, quality);
  took('buildStreetAndYard');
  scene.add(streetYard.group);

  const elevator = buildElevatorSystem(scene, mats, o.elevator);
  took('buildElevatorSystem');
  const basketball = buildBasketballPhysics(quality, o.basketball);
  took('buildBasketballPhysics');
  scene.add(basketball.group);

  const interactables = new InteractableManager(scene, gb, mats);
  took('new InteractableManager');
  interactables.attachAssemblyHall(assemblyHall);

  return {
    gb,
    staticMeshes,
    archDetails,
    classroomFurn,
    teacherBoards,
    computerLabs,
    corridorFurn,
    restrooms,
    library,
    assemblyHall,
    windows,
    exterior,
    streetYard,
    elevator,
    basketball,
    interactables,
    zoneTargets: {
      archDetails: archDetails.group,
      classroomFurn: classroomFurn.group,
      teacherBoards: teacherBoards.group,
      computerLabs: computerLabs.group,
      corridorFurn: corridorFurn.group,
      restrooms: restrooms.group,
      library: library.group,
      assemblyHall: assemblyHall.group,
      elevator: elevator.group,
      basketball: basketball.group,
      streetYard: streetYard.group,
    },
    disposables: [plateTex, ...exterior.disposables],
  };
}

/** Frustum bounds, static / room / tree chunks and the shadow policy. Call after everything is in the scene. */
export function registerSchoolCulling(
  optimizer: SceneOptimizer,
  scene: THREE.Scene,
  skyMesh: THREE.Mesh,
  shell: SchoolShell,
  quality: QualityPreset,
  lowFollowingShadows: boolean,
): void {
  const roomChunks = [
    ...(shell.classroomFurn.cullChunks ?? []),
    ...(shell.teacherBoards.cullChunks ?? []),
    ...(shell.computerLabs.cullChunks ?? []),
    ...(shell.corridorFurn.cullChunks ?? []),
    ...(shell.restrooms.cullChunks ?? []),
    ...(shell.library.cullChunks ?? []),
  ];
  optimizer.optimizeSceneBounds(scene, skyMesh);
  optimizer.registerStaticChunks(shell.staticMeshes);
  optimizer.registerRoomChunks(roomChunks);
  optimizer.registerTreeCells(shell.exterior.treeCells);
  optimizer.registerCullingGroups(shell.zoneTargets);
  optimizer.applyShadowPolicy(scene, quality, lowFollowingShadows);
}
