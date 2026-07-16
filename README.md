# FriendCall

Eine kleine Web-App zum Chatten, Telefonieren (Video/Audio) und Bildschirmteilen mit Freunden.
Läuft komplett im Browser – deine Freunde brauchen nichts zu installieren, nur einen Link öffnen.

## 1. Voraussetzungen

- [Node.js](https://nodejs.org/) (Version 18 oder neuer) muss installiert sein.

## 2. Lokal starten (zum Testen im selben WLAN)

```bash
npm install
npm start
```

Danach ist die App unter `http://localhost:3000` erreichbar.
Damit Freunde im selben WLAN beitreten können, gib ihnen deine lokale IP-Adresse
statt `localhost`, z. B. `http://192.168.1.23:3000` (deine IP findest du z. B. mit
`ipconfig` unter Windows oder `ifconfig` / `ip a` unter Mac/Linux).

## 3. Damit es übers echte Internet funktioniert (nicht nur im selben WLAN)

Dazu musst du die App auf einen Server im Internet hochladen. Kostenlose Optionen:

- **Render.com** (empfohlen, kostenloser Tier): Repo/Ordner hochladen,
  "Web Service" erstellen, Start-Befehl `npm start`.
- **Railway.app**, **Glitch.com** funktionieren ähnlich.

Sobald es dort läuft, bekommst du eine öffentliche URL (z. B. `https://friendcall.onrender.com`),
die du einfach an deine Freunde schickst.

## 4. Wichtig: TURN-Server für zuverlässige Verbindungen

Die App nutzt WebRTC für die direkte Verbindung zwischen den Teilnehmern. Ein
**STUN-Server** (bereits eingebaut, von Google, kostenlos) reicht oft aus – aber
wenn jemand hinter einer sehr strengen Firewall oder einem "symmetrischen NAT"
sitzt (z. B. manche Firmennetzwerke oder Mobilfunknetze), braucht ihr zusätzlich
einen **TURN-Server**, der den Datenverkehr durchschleust.

Kostenlose Optionen zum Ausprobieren:
- [Open Relay Project](https://www.metered.ca/tools/openrelay/) (kostenlose TURN-Zugangsdaten)
- [Twilio](https://www.twilio.com/docs/stun-turn) (mit kostenlosem Testguthaben)

Trag die Zugangsdaten dann in `public/client.js` im Array `ICE_SERVERS` ein, z. B.:

```js
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  {
    urls: 'turn:dein-turn-server.com:3478',
    username: 'DEIN_BENUTZERNAME',
    credential: 'DEIN_PASSWORT',
  },
];
```

## 5. Nutzung

1. Namen und einen frei wählbaren Raumnamen eingeben (z. B. "Zockerabend").
2. Alle, die denselben Raumnamen benutzen, landen im selben Call.
3. Buttons oben rechts:
   - 🎙️ Mikrofon stumm/laut
   - 📷 Kamera an/aus
   - 🖥️ Bildschirm teilen (ersetzt dein Kamerabild bei allen anderen)
   - 📞 Raum verlassen

## Grenzen dieser einfachen Version

- Jeder verbindet sich direkt mit jedem ("Mesh"). Das funktioniert gut für
  kleine Gruppen (bis ca. 5–6 Personen), wird bei mehr Teilnehmern aber
  langsam, weil jeder Rechner viele Verbindungen gleichzeitig halten muss.
- Es gibt keine Aufzeichnung, keine Nutzerkonten und keinen Verlauf –
  Nachrichten verschwinden, sobald alle den Raum verlassen haben.
- Für dauerhaften, stabilen Betrieb mit vielen Leuten wäre eine "SFU"-Architektur
  (z. B. mit mediasoup oder LiveKit) sinnvoller – das wäre aber deutlich
  aufwändiger umzusetzen.
