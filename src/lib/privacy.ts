/**
 * Política de tratamiento de datos personales (Ley 1581 de 2012 y Decreto 1377 de 2013).
 * El texto vive aquí para que la página pública, la pantalla de consentimiento y las pruebas usen lo mismo.
 *
 * Al cambiar el contenido de la política de forma sustancial, sube `PRIVACY_VERSION`: todas las cuentas
 * tendrán que aceptarla de nuevo la próxima vez que entren.
 */

export const PRIVACY_VERSION = "2026-12";
export const PRIVACY_UPDATED = "diciembre de 2026";

/** Datos del responsable. Se completan con variables de entorno (NEXT_PUBLIC_*); si faltan, se ven los marcadores. */
export const CONTROLLER = {
  name: process.env.NEXT_PUBLIC_ORG_NAME || "[Nombre del conjunto residencial]",
  nit: process.env.NEXT_PUBLIC_ORG_NIT || "[NIT]",
  email: process.env.NEXT_PUBLIC_ORG_EMAIL || "[correo de contacto]",
  address: process.env.NEXT_PUBLIC_ORG_ADDRESS || "[dirección]",
};

/** ¿Esta cuenta debe aceptar (o volver a aceptar) la política? */
export const needsConsent = (accepted: string | null | undefined) => accepted !== PRIVACY_VERSION;

export type PolicySection = { title: string; paragraphs?: string[]; items?: string[] };

export const POLICY_SECTIONS: PolicySection[] = [
  {
    title: "1. Quién es el responsable",
    paragraphs: [
      `${CONTROLLER.name} (NIT ${CONTROLLER.nit}), con domicilio en ${CONTROLLER.address}, es el responsable del tratamiento de los datos personales que se recogen en Nexum. Puedes escribirnos a ${CONTROLLER.email}.`,
      "Nexum es la herramienta con la que la administración del conjunto atiende paquetería, reservas, accesos, comunicados, asambleas y solicitudes de los residentes.",
    ],
  },
  {
    title: "2. Qué datos recogemos",
    items: [
      "Cuenta y contacto: nombre, correo, celular (opcional) y la unidad a la que perteneces.",
      "Vehículos: placa, tipo y una foto opcional.",
      "Visitantes que registras o que registra la portería: nombre, documento (solo lo ve el personal) y placa si llega en vehículo.",
      "Paquetería y servicios: fotos de los paquetes que llegan a tu unidad, reservas de zonas comunes y registros de ingreso o salida de vehículos.",
      "Participación: votaciones en asambleas, asistencia y poderes, lecturas de comunicados, y las solicitudes o PQRS que envíes con sus archivos adjuntos.",
      "Técnicos: dispositivo y navegador cuando activas las notificaciones o reportas un problema, y registros de errores de la aplicación (sin contraseñas ni contenido de formularios).",
    ],
  },
  {
    title: "3. Para qué los usamos",
    items: [
      "Identificarte y darte acceso solo a lo que corresponde a tu unidad y a tu rol.",
      "Gestionar la convivencia y los servicios del conjunto: avisar de paquetes, controlar accesos, reservar zonas comunes, convocar asambleas y registrar votaciones.",
      "Atender tus solicitudes, peticiones, quejas y reclamos.",
      "Enviarte avisos por notificaciones push o, si lo activas, por WhatsApp.",
      "Mantener la seguridad del conjunto y de la aplicación, y cumplir obligaciones legales (por ejemplo, la Ley 675 de 2001).",
    ],
    paragraphs: ["No vendemos tus datos ni los usamos para publicidad."],
  },
  {
    title: "4. Con quién los compartimos",
    paragraphs: [
      "Solo los ven las personas de la administración y la portería que los necesitan para su trabajo. Para funcionar usamos proveedores que tratan los datos por encargo nuestro:",
    ],
    items: [
      "Supabase: base de datos, autenticación y almacenamiento de archivos.",
      "Vercel: alojamiento de la aplicación.",
      "Meta (WhatsApp): únicamente si activas los avisos por WhatsApp, con tu celular.",
    ],
  },
  {
    title: "5. Cuánto tiempo los conservamos",
    items: [
      "El documento de los visitantes se borra automáticamente a los 90 días.",
      "Los registros de errores técnicos se borran a los 60 días.",
      "Los datos de tu cuenta se conservan mientras vivas en el conjunto; si dejas de ser residente o pides la supresión, se eliminan o se anonimizan, salvo los que la ley nos obligue a guardar (actas de asamblea, por ejemplo).",
    ],
  },
  {
    title: "6. Tus derechos",
    paragraphs: ["Como titular de los datos puedes, en cualquier momento:"],
    items: [
      "Conocer, actualizar y rectificar tus datos.",
      "Pedir prueba de la autorización que diste y saber el uso que se les ha dado.",
      "Revocar la autorización y pedir la supresión de tus datos cuando no haya un deber legal de conservarlos.",
      "Presentar quejas ante la Superintendencia de Industria y Comercio.",
    ],
  },
  {
    title: "7. Cómo ejercer tus derechos",
    paragraphs: [
      "En «Mis datos» (dentro de la aplicación) puedes descargar una copia de tu información y solicitar la eliminación de tu cuenta. También puedes escribir a la administración por el Centro de ayuda o al correo de contacto. Respondemos las consultas en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles.",
    ],
  },
  {
    title: "8. Menores de edad",
    paragraphs: [
      "Las cuentas son para adultos. Los datos de menores solo se tratan cuando un adulto responsable los registra (por ejemplo, un visitante) y con respeto a su interés superior.",
    ],
  },
  {
    title: "9. Cambios a esta política",
    paragraphs: [
      "Si la política cambia de forma importante te lo avisaremos y te pediremos aceptarla de nuevo la próxima vez que entres. La versión vigente es la " +
        `${PRIVACY_VERSION} (${PRIVACY_UPDATED}).`,
    ],
  },
];
