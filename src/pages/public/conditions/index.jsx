// Conditions générales d'utilisation de la plateforme GesTrack Business — valables pour
// tous les utilisateurs (commerçants) et pour les visiteurs des catalogues publics.
import React from 'react';
import { Link } from 'react-router-dom';
import { ROUTES, mailto } from '@/utils/url/frontend';
import PageLegale, { Section } from '@/pages/public/components/PageLegale';
import { EDITEUR } from '@/pages/public/constants';

const Conditions = () => (
  <PageLegale titre="Conditions d'utilisation"
    intro={`Les présentes conditions encadrent l'utilisation de GesTrack Business (${EDITEUR.site}), application de gestion commerciale éditée par ${EDITEUR.nom}. Créer un compte ou utiliser le service vaut acceptation de ces conditions.`}>

    <Section titre="1. Le service">
      <p>
        GesTrack Business permet à un commerçant de gérer son activité : stock de la boutique et
        du magasin, ventes, factures, clients et dettes, fournisseurs et commandes, finances, et
        un catalogue en ligne facultatif. GesTrack est un outil de gestion : il n'intervient pas
        dans les ventes entre un commerçant et ses clients et n'encaisse aucun paiement.
      </p>
    </Section>

    <Section titre="2. Compte utilisateur">
      <ul>
        <li>Un compte est créé avec une adresse e-mail vérifiée par un code et un mot de passe, ou
          avec « Continuer avec Google ». Un compte Google ne peut être relié qu'à un seul compte
          GesTrack, celui qui porte la même adresse e-mail.</li>
        <li>Vous êtes responsable de la confidentialité de votre mot de passe de connexion et du
          code de l'application, et de toute action effectuée depuis votre compte.</li>
        <li>Les informations fournies doivent être exactes. Un compte est personnel à son
          titulaire et à son activité.</li>
      </ul>
    </Section>

    <Section titre="3. Accès, période d'essai et abonnement">
      <ul>
        <li><strong>Approbation.</strong> Un nouveau compte doit être approuvé par
          l'administrateur avant de pouvoir être utilisé.</li>
        <li><strong>Essai gratuit.</strong> L'accès peut commencer par une période d'essai gratuite
          (30 jours, sauf indication contraire dans l'application), avec des limites d'utilisation
          par jour réduites. Il n'existe pas de version gratuite sans limite de durée : à la fin de
          l'essai, la poursuite de l'utilisation demande un abonnement payant.</li>
        <li><strong>Plans et prix.</strong> Les plans, leurs fonctionnalités, leurs limites par jour
          et leurs prix sont présentés sur la page <Link to={ROUTES.tarifs}>Tarifs</Link>.
          L'abonnement est payé d'avance pour la durée choisie (1 mois, 3 mois ou 1 an) et activé
          par l'administrateur à réception du paiement. Les prix peuvent évoluer : un nouveau prix
          ne s'applique jamais à une période déjà payée, seulement au renouvellement suivant.</li>
        <li><strong>Limites par jour.</strong> Chaque plan comprend un nombre de lectures et
          d'écritures par jour. Quand la limite du jour est atteinte, l'application est mise en
          pause jusqu'au lendemain 9h00 (heure de Douala) : ce n'est pas une panne, et aucune
          donnée n'est perdue. Un plan supérieur offre des limites plus élevées.</li>
        <li><strong>Fin de l'essai ou de l'abonnement.</strong> Le compte passe en <strong>lecture
          seule</strong> : l'application affiche uniquement les dernières données déjà enregistrées
          sur votre appareil, sans les actualiser, et ne permet plus d'ajouter ni de modifier quoi
          que ce soit. Si ces données ne sont plus sur l'appareil (déconnexion, cache du navigateur
          effacé, autre téléphone), plus rien n'est affiché tant qu'un plan n'est pas activé.</li>
        <li><strong>Vos données restent conservées</strong> sur nos serveurs pendant une suspension
          ou après la fin de l'abonnement, et réapparaissent entièrement dès la réactivation, sauf
          si vous demandez la suppression de votre compte (article 8).</li>
      </ul>
    </Section>

    <Section titre="4. Vos données">
      <p>
        Les données que vous saisissez (produits, clients, factures, dettes, fournisseurs…) vous
        appartiennent. Elles sont propres à votre compte : aucun autre utilisateur ne peut les
        consulter. Vous pouvez les exporter depuis les paramètres de l'application. Le traitement
        des données personnelles est décrit dans la{' '}
        <Link to={ROUTES.confidentialite}>politique de confidentialité</Link>.
      </p>
      <p>
        Vous restez responsable des informations que vous enregistrez sur vos propres clients
        (noms, téléphones, dettes) et de leur utilisation conforme à la réglementation applicable.
      </p>
    </Section>

    <Section titre="5. Catalogue public et boutique protégée">
      <ul>
        <li>Le catalogue en ligne n'est visible que si vous l'activez. Vous choisissez les
          produits dont le prix est affiché ; le prix d'achat et le stock exact ne sont jamais
          publiés.</li>
        <li>Les prix, descriptions, photos et disponibilités affichés sont fixés par le
          commerçant, qui en est seul responsable. Ils sont donnés à titre indicatif et ne
          constituent pas une offre engageant GesTrack.</li>
        <li>Les visiteurs peuvent envoyer un message à la boutique : ce message, avec le nom et le
          numéro saisis, est transmis uniquement au commerçant concerné, qui est seul responsable
          de la suite donnée (réponse, vente, livraison, paiement).</li>
      </ul>
    </Section>

    <Section titre="6. Contenus interdits et modération">
      <p>
        Il est interdit de publier des produits illégaux, contrefaits ou dangereux, des contenus
        injurieux, haineux, obscènes ou trompeurs, ou d'utiliser le service pour du spam ou une
        fraude. Les contenus publiés peuvent être vérifiés automatiquement et masqués ; en cas de
        manquement, l'administrateur peut masquer un contenu, suspendre ou supprimer un compte.
      </p>
    </Section>

    <Section titre="7. Disponibilité et responsabilité">
      <p>
        Le service est fourni « en l'état ». Nous faisons le nécessaire pour qu'il soit disponible
        et fiable, sans pouvoir garantir l'absence d'interruption (maintenance, panne d'un
        hébergeur, coupure réseau). Les calculs de l'application (stock, bénéfices, encaissements)
        dépendent des informations saisies : vérifiez-les avant toute décision importante.
        GesTrack ne peut être tenu responsable des pertes résultant d'une saisie erronée, d'une
        utilisation non conforme ou d'un litige entre un commerçant et ses clients.
      </p>
    </Section>

    <Section titre="8. Fin d'utilisation et suppression du compte">
      <p>
        Vous pouvez cesser d'utiliser le service à tout moment. Ne pas renouveler son abonnement ne
        supprime pas le compte : les données restent conservées (article 3).
      </p>
      <ul>
        <li><strong>Demande de suppression.</strong> Depuis l'application (Paramètres › Compte
          › Sécurité › Supprimer mon compte), après confirmation par un code envoyé à votre adresse
          e-mail, ou en écrivant à <a href={mailto(EDITEUR.email, { sujet: 'Suppression de mon compte' })}>{EDITEUR.email}</a>.</li>
        <li><strong>Délai de 30 jours.</strong> Après la demande, vous êtes déconnecté et la
          suppression a lieu 30 jours plus tard. Pendant ce délai, il suffit de vous reconnecter
          pour annuler la demande : rien n'est supprimé.</li>
        <li><strong>Suppression définitive.</strong> À l'issue du délai, le compte et toutes ses
          données (produits, stock, factures, clients, dettes, fournisseurs, finances, messages,
          photos, paramètres) sont supprimés définitivement et ne peuvent plus être récupérés,
          même par l'administrateur. Une période d'abonnement non utilisée n'est pas remboursée.</li>
        <li>Pensez à exporter vos données (Paramètres › Exports) avant de demander la suppression.</li>
        <li>En cas de manquement grave à ces conditions (article 6), l'administrateur peut
          suspendre ou supprimer un compte.</li>
      </ul>
    </Section>

    <Section titre="9. Modification des conditions">
      <p>
        Ces conditions, comme les plans et les prix, peuvent évoluer avec le service. La date de
        mise à jour figure en haut de cette page ; une modification importante (prix, limites,
        fonctionnement de l'accès) est signalée dans l'application avant de s'appliquer.
        Continuer à utiliser le service après ce signalement vaut acceptation des nouvelles
        conditions.
      </p>
    </Section>

    <Section titre="10. Droit applicable et contact">
      <p>
        Ces conditions sont régies par le droit en vigueur au {EDITEUR.pays}. Pour toute question
        ou réclamation : <a href={mailto(EDITEUR.email)}>{EDITEUR.email}</a>.
      </p>
    </Section>
  </PageLegale>
);

export default Conditions;
