const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason
} = require('@whiskeysockets/baileys');
const pino = require('pino');

const NOMBRE_BOT = 'TortaDeTamal';
const AUTOR_BOT = 'Nix';
const NUMERO_AUTOR = '527224087357@s.whatsapp.net';
const NUMERO_BOT = '527224087357';

const puntosTeam = {};
const dailysHoy = {};
let codigoSolicitado = false;

function obtenerFechaHoy() {
  return new Date().toLocaleDateString('es-MX', {
    timeZone: 'America/Mexico_City'
  });
}

async function iniciarBot() {
  const { state, saveCreds } = await useMultiFileAuthState('./sesion_tortadetamal');

  const sock = makeWASocket({
    logger: pino({ level: 'silent' }),
    auth: state
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if ((qr || connection === 'connecting') && !sock.authState.creds.registered && !codigoSolicitado) {
      codigoSolicitado = true;
      setTimeout(async () => {
        try {
          const code = await sock.requestPairingCode(NUMERO_BOT);
          const limpio = code?.match(/.{1,4}/g)?.join('-') || code;
          console.log(`\n========================================`);
          console.log(`CODIGO PARA ${NOMBRE_BOT}: ${limpio}`);
          console.log(`Ponlo en WhatsApp > Dispositivos vinculados > Vincular con numero de telefono`);
          console.log(`========================================\n`);
        } catch (err) {
          console.log('Error al pedir codigo:', err.message);
          codigoSolicitado = false;
        }
      }, 2500);
    }

    if (connection === 'close') {
      codigoSolicitado = false;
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

    const comando = texto.split(/\s+/)[0].toLowerCase();
    const detalleDaily = texto.slice(comando.length).trim();

    if (comando === '#info') {
      await sock.sendMessage(
        chatId,
        {
          text: `*${NOMBRE_BOT}* (creado por *${AUTOR_BOT}*)\nComandos activos: #daily, #dailys, #puntos, #resetdailys, #info`
        },
        { quoted: msg }
      );
    }

    if (comando === '#daily') {
      const hoy = obtenerFechaHoy();
      dailysHoy[hoy] = dailysHoy[hoy] || {};

      if (dailysHoy[hoy][remitente]) {
        await sock.sendMessage(
          chatId,
          {
            text: `Ya registraste tu *#daily* de hoy (${hoy}). Total acumulado: *${puntosTeam[remitente] || 0} pts*.`
          },
          { quoted: msg }
        );
        return;
      }

      dailysHoy[hoy][remitente] = detalleDaily || 'Registrado';
      puntosTeam[remitente] = (puntosTeam[remitente] || 0) + 1;

      await sock.sendMessage(
        chatId,
        {
          text: `*[${NOMBRE_BOT}]* Daily de hoy (${hoy}) anotado para @${remitente.split('@')[0]}${
            detalleDaily ? `: _${detalleDaily}_` : ''
          }\nPuntos totales: *${puntosTeam[remitente]}*`,
          mentions: [remitente]
        },
        { quoted: msg }
      );
    }

    if (comando === '#dailys' || comando === '#puntos') {
      const hoy = obtenerFechaHoy();
      const registrosHoy = Object.keys(dailysHoy[hoy] || {});
      const ranking = Object.entries(puntosTeam)
        .sort((a, b) => b[1] - a[1])
        .map(([user, pts], i) => `${i + 1}. @${user.split('@')[0]} — *${pts} pts*`)
        .join('\n');

      const menciones = Array.from(new Set([...Object.keys(puntosTeam), ...registrosHoy]));

      const textoFinal =
        `*${NOMBRE_BOT} — Dailys (${hoy})*\n` +
        `Completaron daily hoy: *${registrosHoy.length}*\n\n` +
        `*Tabla de puntos:*\n${ranking || 'Aún no hay puntos registrados.'}`;

      await sock.sendMessage(
        chatId,
        { text: textoFinal, mentions: menciones },
        { quoted: msg }
      );
    }

    if (comando === '#resetdailys') {
      if (remitente !== NUMERO_AUTOR) {
        await sock.sendMessage(
          chatId,
          { text: `Solo *${AUTOR_BOT}* puede reiniciar los dailys y puntos.` },
          { quoted: msg }
        );
        return;
      }

      for (const k of Object.keys(puntosTeam)) delete puntosTeam[k];
      for (const f of Object.keys(dailysHoy)) delete dailysHoy[f];

      await sock.sendMessage(
        chatId,
        { text: `Dailys y puntos reiniciados por *${AUTOR_BOT}*.` },
        { quoted: msg }
      );
    }
  });
}

iniciarBot();
    
