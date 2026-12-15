# Asset Credits & Licenses

All external textures and HDRI environment maps used in **Kasbi City 3D** are released under **CC0 1.0 Universal (Public Domain)** via [Poly Haven](https://polyhaven.com).

## PBR Surface Textures (`public/textures/`)

| Local Folder | Poly Haven Asset | Usage | License | Source URL |
| :--- | :--- | :--- | :--- | :--- |
| `public/textures/plaster/` | `painted_plaster_wall` | Interior classroom & corridor painted plaster walls | CC0 1.0 | https://polyhaven.com/a/painted_plaster_wall |
| `public/textures/terrazzo/` | `terrazzo_tiles` | Main corridors, atrium, and canteen terrazzo floor tiles | CC0 1.0 | https://polyhaven.com/a/terrazzo_tiles |
| `public/textures/laminate/` | `laminate_floor_02` | Classroom wood laminate flooring | CC0 1.0 | https://polyhaven.com/a/laminate_floor_02 |
| `public/textures/restroom/` | `square_tiled_wall` | Restroom ceramic wall & floor tiles (20×20 cm) | CC0 1.0 | https://polyhaven.com/a/square_tiled_wall |
| `public/textures/ceiling/` | `ceiling_interior` | Acoustic Armstrong-style ceiling panels (60×60 cm) | CC0 1.0 | https://polyhaven.com/a/ceiling_interior |
| `public/textures/facade/` | `white_plaster_02` | Exterior facade plaster, terracotta & grey cladding panels | CC0 1.0 | https://polyhaven.com/a/white_plaster_02 |
| `public/textures/concrete/` | `brushed_concrete` | Stair treads, landings, concrete plinths & curbs | CC0 1.0 | https://polyhaven.com/a/brushed_concrete |
| `public/textures/asphalt/` | `asphalt_02` | Entrance street & perimeter asphalt road | CC0 1.0 | https://polyhaven.com/a/asphalt_02 |
| `public/textures/paving/` | `interlocking_concrete_pavers` | Front courtyard & walkway paving tiles (bruschatka) | CC0 1.0 | https://polyhaven.com/a/interlocking_concrete_pavers |
| `public/textures/grass/` | `leafy_grass` | School yard lawn & green landscaping areas | CC0 1.0 | https://polyhaven.com/a/leafy_grass |

## Sky & Lighting HDRI (`public/hdr/`)

| Local File | Poly Haven Asset | Usage | License | Source URL |
| :--- | :--- | :--- | :--- | :--- |
| `public/hdr/sky_1k.hdr` | `kloofendal_43d_clear_puresky` (1K) | Clear sunny daylight sky & IBL (`low` / `medium`) | CC0 1.0 | https://polyhaven.com/a/kloofendal_43d_clear_puresky |
| `public/hdr/sky_2k.hdr` | `kloofendal_43d_clear_puresky` (2K) | Clear sunny daylight sky & IBL (`high`) | CC0 1.0 | https://polyhaven.com/a/kloofendal_43d_clear_puresky |

## School Identity Assets (`public/assets/aistudio/`)

- `image_62a1cd91.png` — Official Agency emblem (user-supplied school asset).
- `image_21f5601b.png` — Official Agency vertical flag banner (user-supplied school asset).

## Procedural 3D Interior Geometry (`src/world/`)

- All Stage 2 interior furniture, ergonomic student desks & chairs, teacher desks, interactive smartboard slides, live wall clocks, PC workstations with curved cables, corridor lockers, sorting bins, fire cabinets, CCTV domes, door hardware, and sculpted ceramic restroom fixtures are 100% procedurally generated via Three.js (`InstancedMesh`, `ExtrudeGeometry`, `LatheGeometry`, `TubeGeometry`, and HTML5 Canvas) with zero additional external asset downloads.
- All Stage 3 Library (`src/world/library.ts`: bookshelves, 3,000+ instanced books with book-spine atlas & impostors, reading lounge, globe, magazine/newspaper racks) and Assembly Hall (`src/world/assemblyHall.ts`: pleated velvet curtains, interactive LED screen, podium + mic, PA speakers, lighting truss + SpotLights, 234 instanced folding auditorium chairs, acoustic wall panels, sconces, EXIT icon) assets are 100% procedurally generated in Three.js with zero external downloads.


