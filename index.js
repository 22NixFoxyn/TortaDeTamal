const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcode = require('qrcode-terminal');

const NOMBRE_BOT = 'TortaDeTamal';
const AUTOR_BOT = 'Nix';
const NUMERO_AUTOR = '527224087357@s.whatsapp.net';

const puntosTeam = {};

async function iniciarBot() {
  const { state, saveCreds } = await useMultiFileAuthState('./sesion_tortadetamal');

  const sock = makeWASocket({
    logger: pino({ level: 'silent' }),
    auth: state
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log(`Escanea este QR para vincular a ${NOMBRE_BOT}:`);
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'close') {
      const codigo = lastDisconnect?.error?.output?.statusCode;
      const reconectar = codigo !== DisconnectReason.loggedOut;
      if (reconectar) iniciarBot();
    } else if (connection === 'open') {
      console.log(`${NOMBRE_BOT} (por ${AUTOR_BOT}) conectado y listo.`);
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;

    const chatId = msg.key.remoteJid;
    const remitente = msg.key.participant || chatId;
    const texto = (
      msg.message.conversation ||
      msg.message.extendedTextMessage?.text ||
      ''
    ).trim();

    if (texto === '!info') {
      await sock.sendMessage(
        chatId,
        { text: `Bot: *${NOMBRE_BOT}*\nAutor: *${AUTOR_BOT}*\nEstado: Activo para el team.` },
        { quoted: msg }
      );
    }

    if (texto === '!punto') {
      puntosTeam[remitente] = (puntosTeam[remitente] || 0) + 1;
      await sock.sendMessage(
        chatId,
        { text: `[${NOMBRE_BOT}] Punto sumado. Total actual: ${puntosTeam[remitente]}` },
        { quoted: msg }
      );
    }

    if (texto === '!puntos') {
      const lista = Object.entries(puntosTeam)
        .map(([user, pts], i) => `${i + 1}. @${user.split('@')[0]}: ${pts} pts`)
        .join('\n');
      const menciones = Object.keys(puntosTeam);

      await sock.sendMessage(
        chatId,
        {
          text: lista ? `Tabla del team (${NOMBRE_BOT}):\n${lista}` : 'Aún no hay puntos registrados.',
          mentions: menciones
        },
        { quoted: msg }
      );
    }

    if (texto === '!resetpuntos') {
      if (remitente !== NUMERO_AUTOR) {
        await sock.sendMessage(
          chatId,
          { text: `Solo ${AUTOR_BOT} puede reiniciar los puntos.` },
          { quoted: msg }
        );
        return;
      }

      for (const clave of Object.keys(puntosTeam)) {
        delete puntosTeam[clave];
      }

      await sock.sendMessage(
        chatId,
        { text: `Puntos reiniciados por ${AUTOR_BOT}.` },
        { quoted: msg }
      );
    }
  });
}

iniciarBot();
        
