// État de l'installation de GesTrack (PWA), sur tous les écrans — voir utils/installationAppli.js.
//  peutInstaller : le navigateur a fourni sa fenêtre d'installation (Chrome, Edge… mobile et ordinateur)
//  estInstalle   : ouverte en mode application, ou déjà installée depuis ce navigateur
//  mode          : 'invite' | 'ios' | 'mac-safari' | null (voir modeInstallation)
//  installer()   : ouvre la fenêtre du navigateur, renvoie true si acceptée
import { useEffect, useState } from 'react';
import {
  EVT_APPLI_INSTALLABLE, evenementInstallation, estInstallee, lancerInstallation, modeInstallation,
} from '@/utils/installationAppli';

const lire = () => ({ peutInstaller: !!evenementInstallation(), estInstalle: estInstallee() });

const useInstallPWA = () => {
  const [etat, setEtat] = useState(lire);

  useEffect(() => {
    const maj = () => setEtat(lire());
    maj(); // évènement arrivé entre le premier rendu et l'abonnement
    window.addEventListener(EVT_APPLI_INSTALLABLE, maj);
    // Passage en mode application (ex. Chrome ouvre la fenêtre de l'appli juste installée)
    const media = window.matchMedia?.('(display-mode: standalone)');
    media?.addEventListener?.('change', maj);
    return () => {
      window.removeEventListener(EVT_APPLI_INSTALLABLE, maj);
      media?.removeEventListener?.('change', maj);
    };
  }, []);

  return { ...etat, mode: modeInstallation(), installer: lancerInstallation };
};

export default useInstallPWA;
