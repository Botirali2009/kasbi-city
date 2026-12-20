import InfiosDesktop from '../infios/desktop/InfiosDesktop';
import type { PcSession, Spot } from '../types/scene';

interface SchoolPcModalProps {
  session: PcSession;
  onStandUp: (shutdown?: boolean) => void;
  onTeleport?: (spot: Spot) => void;
}

export default function SchoolPcModal({ session, onStandUp, onTeleport }: SchoolPcModalProps) {
  return (
    <InfiosDesktop
      pcId={session.id}
      pcLabel={session.label}
      onStandUp={onStandUp}
      onTeleport={onTeleport}
    />
  );
}
