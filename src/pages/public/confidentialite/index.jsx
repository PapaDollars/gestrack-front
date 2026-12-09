// Politique de confidentialité de la plateforme GesTrack Business — commune à tous les
// comptes (commerçants) et aux visiteurs des catalogues publics. Page publique aussi exigée
// pour les fiches Google Play des catalogues publiés en application.
import React from 'react';
import { mailto } from '@/utils/url/frontend';
import PageLegale, { Section } from '@/pages/public/components/PageLegale';
import { EDITEUR, PRESTATAIRES } from '@/pages/public/constants';

const PolitiqueConfidentialite = () => (
  <PageLegale titre="Politique de confidentialité"
    intro={`Cette politique explique quelles données GesTrack Business (${EDITEUR.site}) traite, pourquoi, et comment exercer vos droits. Elle concerne les commerçants qui utilisent l'application et les visiteurs des catalogues publics.`}>

    <Section titre="1. Visiteurs des catalogues publics">
      <ul>
        <li><strong>Sans inscription.</strong> Un identifiant anonyme est créé et conservé sur
          votre appareil. Il sert uniquement à afficher les rubriques « Pour vous », « Historique »
          et « Populaire » en comptant les produits consultés. Il n'est relié ni à votre nom ni à
          votre numéro.</li>
        <li><strong>Formulaire de contact.</strong> Si vous écrivez à une boutique, votre nom,
          votre numéro de téléphone et votre message sont transmis uniquement à cette boutique,
          pour qu'elle vous recontacte.</li>
        <li><strong>Boutique protégée.</strong> Le mot de passe saisi sert seulement à ouvrir la
          boutique ; le contenu affiché peut être gardé sur votre appareil pour éviter de le
          ressaisir.</li>
      </ul>
    </Section>

    <Section titre="2. Commerçants (titulaires d'un compte)">
      <ul>
        <li><strong>Compte :</strong> adresse e-mail, nom, prénom et données de connexion, pour
          vous identifier, sécuriser l'accès (codes envoyés par e-mail) et gérer votre accès.</li>
        <li><strong>Connexion avec Google</strong> (si vous la choisissez) : Google nous transmet
          votre adresse e-mail (vérifiée par Google), votre prénom, votre nom, votre photo de
          profil et un identifiant de compte Google, qui sert seulement à vous reconnaître à la
          connexion suivante. Nous ne recevons jamais votre mot de passe Google ni l'accès à vos
          autres services Google.</li>
        <li><strong>Abonnement et utilisation :</strong> plan choisi, dates d'activation et de fin,
          et nombre d'opérations effectuées chaque jour, pour appliquer les limites de votre plan
          et calculer la facturation de l'offre sur devis.</li>
        <li><strong>Données de gestion :</strong> produits, stock, factures, clients, dettes,
          fournisseurs, finances et paramètres que vous saisissez, pour vous fournir le service.
          Elles sont propres à votre compte et ne sont visibles par aucun autre utilisateur.</li>
        <li><strong>Catalogue :</strong> seuls les produits, photos et prix que vous choisissez
          de rendre publics apparaissent sur votre catalogue ; prix d'achat et stock exact n'y
          figurent jamais.</li>
      </ul>
      <p>
        Les informations que vous enregistrez sur vos propres clients (noms, téléphones, dettes)
        sont traitées pour votre compte : vous en êtes responsable vis-à-vis d'eux.
      </p>
    </Section>

    <Section titre="3. Données gardées sur votre appareil">
      <p>
        Pour fonctionner sans connexion et rester rapide, l'application garde une copie de vos
        listes (produits, clients, dettes, magasin, paramètres…) dans le stockage de votre
        navigateur. Les finances (bénéfices) n'y sont jamais copiées. Cette copie est effacée à
        la déconnexion et quand un autre compte se connecte sur le même appareil. À la fin d'un
        essai ou d'un abonnement, c'est cette copie qui est affichée en lecture seule ; l'effacer
        (déconnexion, nettoyage du navigateur) ne supprime rien sur nos serveurs.
      </p>
    </Section>

    <Section titre="4. Ce que nous ne faisons pas">
      <p>
        Nous ne vendons aucune donnée et ne la partageons pas à des fins publicitaires. Il n'y a ni
        publicité ni traqueur publicitaire dans l'application ni sur les catalogues.
      </p>
    </Section>

    <Section titre="5. Hébergement et prestataires">
      <p>Les données sont hébergées et traitées par les prestataires techniques suivants :</p>
      <ul>
        {PRESTATAIRES.map(p => <li key={p.nom}><strong>{p.nom}</strong> — {p.role}</li>)}
      </ul>
      <p>
        Les échanges sont chiffrés (HTTPS). Les mots de passe et codes secrets ne sont jamais
        conservés en clair. Ces prestataires peuvent héberger les données hors du {EDITEUR.pays}.
      </p>
    </Section>

    <Section titre="6. Durée de conservation et suppression">
      <ul>
        <li>Les données d'un compte sont conservées tant que le compte existe, y compris pendant
          une suspension d'accès ou après la fin de l'abonnement.</li>
        <li><strong>Suppression à votre demande :</strong> depuis l'application (Paramètres › Compte
          › Sécurité) ou par e-mail. La suppression a lieu <strong>30 jours</strong> après
          la demande ; vous reconnecter pendant ce délai l'annule. Ensuite, le compte, toutes ses
          données et ses photos sont effacés définitivement de nos serveurs et de ceux de nos
          prestataires.</li>
        <li>Seule une trace minimale est gardée dans le journal d'administration (adresse e-mail,
          date et nombre d'éléments supprimés), pour pouvoir prouver que la suppression a bien été
          faite.</li>
        <li>Les messages des visiteurs sont conservés jusqu'à leur suppression par la boutique, ou
          jusqu'à la suppression du compte de la boutique.</li>
      </ul>
    </Section>

    <Section titre="7. Vos droits">
      <p>
        Vous pouvez demander l'accès à vos données, leur correction ou leur suppression (par
        exemple un message envoyé par erreur à une boutique) en écrivant à{' '}
        <a href={mailto(EDITEUR.email, { sujet: 'Données personnelles' })}>{EDITEUR.email}</a>.
        Les commerçants peuvent aussi corriger et exporter leurs données, et demander la
        suppression de leur compte, directement dans l'application.
      </p>
    </Section>
  </PageLegale>
);

export default PolitiqueConfidentialite;
