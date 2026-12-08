// Paramètres › Rappels et notifications : QUAND GesTrack vous rappelle quelque chose (délai de
// relance des dettes, rappel d'inventaire) et COMMENT il vous prévient (notifications, son).
import React from 'react';
import Rappels from '@/pages/parametres/rappels';
import Notifications from '@/pages/parametres/notifications';

const Titre = ({ children, detail }) => (
  <div className="mb-2">
    <h6 className="fw-bold mb-0" style={{ color: 'var(--bs-body-color)' }}>{children}</h6>
    {detail && <div className="small text-muted">{detail}</div>}
  </div>
);

const RappelsNotifications = () => (
  <div>
    <Titre detail="Quand GesTrack vous rappelle de relancer une dette ou de faire l'inventaire">Rappels</Titre>
    <Rappels />
    <div className="mt-4">
      <Titre detail="Comment GesTrack vous prévient : sur cet appareil, avec ou sans son">Notifications</Titre>
      <Notifications />
    </div>
  </div>
);

export default RappelsNotifications;
