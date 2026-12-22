/**
 * Public settings of the verified account links (Discord, Epic Games, YouTube).
 *
 * A client ID is public (it is shown in the browser address bar during the sign-in); the matching SECRET is
 * stored only in Firebase (firebase functions:secrets:set ...). A link whose clientId is null is simply not
 * deployed: `firebase deploy` then never asks for its secret, and the launcher shows « bientôt disponible ».
 *
 * To turn a link on: paste its client ID here, set its secret(s), then deploy (see firebase/DEPLOYER-LIAISONS.md).
 */
module.exports = {
  /** Firebase project: builds the return address https://europe-west1-<project>.cloudfunctions.net/linkReturn */
  project: 'linkgeek-edff5',

  discord: {
    clientId: '1571118137384894535',      // secret: DISCORD_CLIENT_SECRET
    guildId: '1572054348870066197',       // LinkGeek server, for « Rejoindre le serveur » (secret: DISCORD_BOT_TOKEN)
  },
  epic: {
    clientId: 'xyza7891N2H9mh3JswzknNnVjp8A7lxn', // secret: EPIC_CLIENT_SECRET
  },
  youtube: {
    clientId: '373520330950-u50auf6r5s3b15ef9dupea28spponblg.apps.googleusercontent.com', // « Application Web » OAuth client; secrets: YOUTUBE_CLIENT_SECRET, YOUTUBE_API_KEY
  },
};
