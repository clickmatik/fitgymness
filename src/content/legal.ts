/**
 * DRAFT legal texts (privacy policy and terms of use). TEMPORARY founder copy:
 * written from what the app actually does today, NOT reviewed by a lawyer.
 * Owner details from the founder (2026-12-18); tax ID still pending. Before launch: fill the remaining [brackets], have them reviewed, publish them at a public
 * URL (the App Store asks for one) and bump LEGAL_VERSION.
 */
export const CONTENT_STATUS = 'TEMPORARY' as const;
export const LEGAL_VERSION = 'draft-2026-12-22';

export type LegalDoc = 'privacy' | 'terms';

export interface LegalSection {
  title: string;
  paragraphs: string[];
}

interface LegalText {
  title: string;
  updated: string;
  sections: LegalSection[];
}

const es: Record<LegalDoc, LegalText> = {
  privacy: {
    title: 'Política de privacidad',
    updated: 'Borrador del 19 de diciembre de 2026',
    sections: [
      {
        title: '1. Quién es el responsable',
        paragraphs: [
          'El responsable del tratamiento de tus datos es Clickmatik, con NIF [NIF pendiente] y domicilio en San Rafael, 2, Valencia (España). Puedes escribirnos a business@clickmatik.com para cualquier cuestión sobre privacidad.',
        ],
      },
      {
        title: '2. Qué datos tratamos',
        paragraphs: [
          'Sin cuenta, todo lo que registras (entrenamientos, rutinas, comidas, agua, hábitos, sueño, medidas) se guarda solo en tu dispositivo y no nos llega.',
          'Si creas una cuenta: tu email y tu contraseña (cifrada por nuestro proveedor de autenticación), tu fecha de nacimiento (para comprobar que eres mayor de 18 años), tus preferencias de entrenamiento y alimentación, y los datos que decidas sincronizar en la nube.',
          'Algunos datos pueden revelar información sobre tu salud (por ejemplo, objetivos de nutrición, peso o medidas corporales). Solo se suben a la nube si das un consentimiento específico, que puedes retirar en cualquier momento; al retirarlo se borra la copia del servidor.',
          'Si tienes Pro: el estado de tu suscripción (plan, renovación y caducidad). Los pagos los gestiona Apple o Google; nunca vemos los datos de tu tarjeta.',
          'Si usas el Coach con IA: tus mensajes y, si lo permites, un resumen de tus datos de la app se envían para generar la respuesta. No guardamos el texto de la conversación en el servidor (se queda en tu dispositivo); solo registramos cuántos mensajes usas para aplicar los límites de tu plan.',
          'Si usas Amigos: tu nombre de usuario y nombre visible, tus solicitudes, amistades y bloqueos, lo que decidas publicar (entrenos y logros: nombre del entreno, minutos, ejercicios y series; nunca peso corporal, calorías, fotos ni diario), los ánimos que das y las denuncias que envíes. Tus amigos solo ven lo que publicas mientras tengas activado «Compartir mi actividad». Nadie puede buscar ni listar usuarios: solo te encuentra quien sabe tu nombre de usuario exacto. Si activas los avisos de Amigos en tu móvil, guardamos un identificador de notificaciones de ese dispositivo y tus preferencias de avisos; los avisos se envían a través del servicio de notificaciones de Expo, Apple y Google, y solo contienen el nombre de tu amigo.',
        ],
      },
      {
        title: '3. Para qué y con qué base legal',
        paragraphs: [
          'Para prestarte el servicio que pides (guardar y sincronizar tus datos entre dispositivos y gestionar tu cuenta y tu suscripción): ejecución del contrato.',
          'Para los datos relacionados con la salud: tu consentimiento explícito, que puedes retirar cuando quieras.',
          'Para el Coach con IA: tu consentimiento explícito, que puedes retirar desde la pantalla del Coach.',
          'Para Amigos: ejecución del contrato (la función que activas al crear tu perfil social). Las denuncias se revisan para mantener la comunidad segura (interés legítimo); la persona denunciada no sabe quién la denunció.',
          'Para cumplir obligaciones legales (por ejemplo, fiscales en relación con las suscripciones): obligación legal.',
          'No usamos tus datos para publicidad, no los vendemos y no hacemos perfiles comerciales.',
        ],
      },
      {
        title: '4. Con quién se comparten',
        paragraphs: [
          'Supabase (alojamiento de la base de datos y autenticación), con servidores en la Unión Europea (Irlanda), como encargado del tratamiento.',
          'Open Food Facts: cuando buscas un alimento o escaneas un código de barras, se envía la búsqueda o el código (no tus datos personales) a su servicio público.',
          'Apple y Google, para gestionar las compras dentro de la app, según sus propias políticas. [RevenueCat, si se activa, como encargado para verificar suscripciones.]',
          'Anthropic (proveedor del modelo de IA Claude), solo si usas el Coach con IA y lo has aceptado, como encargado del tratamiento. [Revisar ubicación de los servidores, transferencias internacionales y condiciones de conservación antes del lanzamiento.]',
          'No hay anuncios ni herramientas de analítica de terceros en la app.',
        ],
      },
      {
        title: '5. Cuánto tiempo los guardamos',
        paragraphs: [
          'Mientras tengas la cuenta. Si la eliminas desde la app, se borran tu cuenta y todos tus datos de la nube de forma inmediata. Los datos de tu dispositivo siguen ahí hasta que desinstales la app o los borres.',
          'En Amigos puedes borrar en cualquier momento todo lo que has publicado o tu perfil social completo. [Plazo de conservación de las denuncias tras su revisión: pendiente de decidir.]',
          '[Plazo de conservación de los datos de facturación que exija la ley, si aplica.]',
        ],
      },
      {
        title: '6. Tus derechos',
        paragraphs: [
          'Puedes acceder a tus datos, rectificarlos, suprimirlos, limitar u oponerte a su tratamiento, y pedir su portabilidad. Desde la app puedes exportar tus datos (JSON y CSV) y eliminar tu cuenta.',
          'Para cualquier otra solicitud escribe a business@clickmatik.com. Si crees que no hemos atendido bien tu solicitud, puedes reclamar ante la Agencia Española de Protección de Datos (www.aepd.es).',
        ],
      },
      {
        title: '7. Menores',
        paragraphs: ['Fitgymness es solo para mayores de 18 años. La app lo comprueba con tu fecha de nacimiento.'],
      },
      {
        title: '8. Seguridad',
        paragraphs: [
          'Cada usuario solo puede leer y modificar sus propios datos (reglas de seguridad a nivel de fila en la base de datos). La sesión se guarda cifrada en tu dispositivo y las comunicaciones van cifradas (HTTPS).',
        ],
      },
      {
        title: '9. Cambios',
        paragraphs: ['Si cambiamos esta política te avisaremos en la app antes de que el cambio se aplique.'],
      },
    ],
  },
  terms: {
    title: 'Condiciones de uso',
    updated: 'Borrador del 19 de diciembre de 2026',
    sections: [
      {
        title: '1. Quiénes somos',
        paragraphs: ['Fitgymness es una app de Clickmatik, con NIF [NIF pendiente] y domicilio en San Rafael, 2, Valencia (España). Contacto: business@clickmatik.com.'],
      },
      {
        title: '2. Qué es Fitgymness',
        paragraphs: [
          'Una app para registrar tus entrenamientos, tu alimentación y tus hábitos y ver tu progreso.',
          'No es un servicio médico ni sustituye el consejo de un médico, dietista-nutricionista o entrenador. Los cálculos (calorías, 1RM, etc.) son estimaciones. Consulta a un profesional antes de empezar un programa de ejercicio o una dieta, sobre todo si tienes alguna condición de salud.',
        ],
      },
      {
        title: '3. Requisitos y cuenta',
        paragraphs: [
          'Debes tener al menos 18 años. Puedes usar la app sin cuenta; si creas una, eres responsable de mantener tu contraseña en secreto. Puedes eliminar tu cuenta en cualquier momento desde la app.',
        ],
      },
      {
        title: '4. Uso aceptable',
        paragraphs: [
          'No uses la app para fines ilegales, para intentar acceder a datos de otros usuarios ni para dañar el servicio.',
          'En Amigos, sé respetuoso: no acoses, no envíes spam ni contenido ofensivo y no te hagas pasar por otra persona en tu nombre de usuario. Puedes bloquear y denunciar a cualquiera. Podemos retirar contenido o suspender el acceso a Amigos a quien incumpla estas normas.',
        ],
      },
      {
        title: '5. Plan gratuito y Pro',
        paragraphs: [
          'La app es gratuita. Algunas funciones son exclusivas del plan Pro, que se ofrece como suscripción mensual o anual a través de la App Store o Google Play.',
          'El precio se muestra antes de comprar e incluye los impuestos aplicables. La suscripción se renueva automáticamente al final de cada periodo salvo que la canceles al menos 24 horas antes, desde los ajustes de tu cuenta de Apple o Google. Si hay periodo de prueba, la parte no usada se pierde al suscribirte.',
          'Los reembolsos los gestiona la tienda según sus condiciones. Esto no limita los derechos que te reconoce la ley como consumidor.',
        ],
      },
      {
        title: '6. Contenido y propiedad intelectual',
        paragraphs: [
          'Los datos que registras son tuyos. La app, su diseño y sus textos son de Clickmatik. Algunos datos de alimentos proceden de Open Food Facts (licencia ODbL) y de la tabla Ciqual (ANSES); se indica en la app.',
        ],
      },
      {
        title: '7. Disponibilidad y responsabilidad',
        paragraphs: [
          'Trabajamos para que la app funcione bien, pero puede tener fallos o interrupciones. Te recomendamos exportar tus datos de vez en cuando. No respondemos de daños derivados de usar la información de la app como consejo médico o de entrenamiento, en la medida en que la ley lo permita.',
        ],
      },
      {
        title: '8. Cambios y ley aplicable',
        paragraphs: [
          'Podemos actualizar estas condiciones; te avisaremos en la app antes de que se apliquen. Se rigen por la ley española. Si eres consumidor, puedes acudir a los tribunales de tu domicilio.',
        ],
      },
    ],
  },
};

const en: Record<LegalDoc, LegalText> = {
  privacy: {
    title: 'Privacy policy',
    updated: 'Draft of 19 December 2026',
    sections: [
      { title: '1. Who is responsible', paragraphs: ['The controller of your data is Clickmatik, tax ID [tax ID pending], address San Rafael, 2, Valencia (Spain). Contact: business@clickmatik.com.'] },
      {
        title: '2. What data we process',
        paragraphs: [
          'Without an account, everything you log (workouts, routines, meals, water, habits, sleep, measurements) stays on your device only and never reaches us.',
          'With an account: your email and password (encrypted by our authentication provider), your birth date (to check you are 18+), your training and food preferences, and the data you choose to sync to the cloud.',
          'Some data may reveal health information (e.g. nutrition goals, weight or body measurements). It is uploaded only with a specific consent you can withdraw at any time; withdrawing deletes the server copy.',
          'With Pro: your subscription status (plan, renewal, expiry). Payments are handled by Apple or Google; we never see your card details.',
          'If you use the AI Coach: your messages and, if you allow it, a summary of your app data are sent to generate the answer. We do not store the conversation text on the server (it stays on your device); we only record how many messages you use to apply your plan limits.',
          'If you use Friends: your username and display name, your requests, friendships and blocks, what you choose to post (workouts and achievements: workout name, minutes, exercises and sets; never body weight, calories, photos or journal), the cheers you give and the reports you send. Friends only see what you post while "Share my activity" is on. Nobody can search or list users: only people who know your exact username can find you. If you turn on Friends notifications on your phone, we keep a notification identifier for that device and your notification preferences; notifications are sent through the Expo, Apple and Google notification services and only contain your friend\'s name.',
        ],
      },
      {
        title: '3. Purposes and legal bases',
        paragraphs: [
          'To provide the service you ask for (storing and syncing your data, managing your account and subscription): performance of a contract.',
          'Health-related data: your explicit consent, which you can withdraw at any time.',
          'AI Coach: your explicit consent, which you can withdraw from the Coach screen.',
          'Friends: performance of a contract (the feature you turn on by creating a social profile). Reports are reviewed to keep the community safe (legitimate interest); the reported person does not learn who reported them.',
          'Legal obligations (e.g. tax rules for subscriptions): legal obligation.',
          'We do not use your data for advertising, do not sell it and do not build marketing profiles.',
        ],
      },
      {
        title: '4. Who we share it with',
        paragraphs: [
          'Supabase (database hosting and authentication), servers in the European Union (Ireland), as processor.',
          'Open Food Facts: when you search for a food or scan a barcode, the search or code (not your personal data) is sent to its public service.',
          'Apple and Google, for in-app purchases, under their own policies. [RevenueCat, if enabled, as processor to verify subscriptions.]',
          'Anthropic (provider of the Claude AI model), only if you use the AI Coach and have agreed, as processor. [Check server location, international transfers and retention terms before launch.]',
          'There are no ads or third-party analytics in the app.',
        ],
      },
      {
        title: '5. How long we keep it',
        paragraphs: [
          'For as long as you keep your account. Deleting it in the app immediately deletes your account and all your cloud data. Data on your device stays until you uninstall the app or delete it.',
          'In Friends you can delete everything you posted, or your whole social profile, at any time. [Retention period for reports after review: to be decided.]',
          '[Retention period for billing records required by law, if any.]',
        ],
      },
      {
        title: '6. Your rights',
        paragraphs: [
          'You can access, correct, delete, restrict or object to the processing of your data and ask for portability. In the app you can export your data (JSON and CSV) and delete your account.',
          'For anything else write to business@clickmatik.com. You can also complain to the Spanish Data Protection Agency (www.aepd.es).',
        ],
      },
      { title: '7. Minors', paragraphs: ['Fitgymness is only for people aged 18 or over. The app checks your birth date.'] },
      { title: '8. Security', paragraphs: ['Each user can only read and change their own data (row-level security in the database). Your session is stored encrypted on your device and traffic is encrypted (HTTPS).'] },
      { title: '9. Changes', paragraphs: ['If we change this policy we will tell you in the app before the change applies.'] },
    ],
  },
  terms: {
    title: 'Terms of use',
    updated: 'Draft of 19 December 2026',
    sections: [
      { title: '1. Who we are', paragraphs: ['Fitgymness is an app by Clickmatik, tax ID [tax ID pending], address San Rafael, 2, Valencia (Spain). Contact: business@clickmatik.com.'] },
      {
        title: '2. What Fitgymness is',
        paragraphs: [
          'An app to log your workouts, food and habits and see your progress.',
          'It is not a medical service and does not replace advice from a doctor, dietitian or coach. Calculations (calories, 1RM, etc.) are estimates. Talk to a professional before starting an exercise programme or diet, especially if you have a health condition.',
        ],
      },
      { title: '3. Eligibility and account', paragraphs: ['You must be 18 or over. You can use the app without an account; if you create one, keep your password secret. You can delete your account at any time in the app.'] },
      {
        title: '4. Acceptable use',
        paragraphs: [
          'Do not use the app for illegal purposes, to try to access other users’ data or to harm the service.',
          'In Friends, be respectful: no harassment, spam or offensive content, and do not impersonate anyone in your username. You can block and report anyone. We may remove content or suspend access to Friends for anyone who breaks these rules.',
        ],
      },
      {
        title: '5. Free plan and Pro',
        paragraphs: [
          'The app is free. Some features are exclusive to Pro, offered as a monthly or annual subscription through the App Store or Google Play.',
          'The price is shown before purchase and includes applicable taxes. The subscription renews automatically at the end of each period unless you cancel at least 24 hours before, in your Apple or Google account settings. If there is a free trial, any unused part is forfeited when you subscribe.',
          'Refunds are handled by the store under its terms. This does not limit your statutory consumer rights.',
        ],
      },
      {
        title: '6. Content and intellectual property',
        paragraphs: ['The data you log is yours. The app, its design and texts belong to Clickmatik. Some food data comes from Open Food Facts (ODbL licence) and the Ciqual table (ANSES), as shown in the app.'],
      },
      {
        title: '7. Availability and liability',
        paragraphs: [
          'We work to keep the app running well, but it may have bugs or outages. We recommend exporting your data from time to time. To the extent permitted by law, we are not liable for harm arising from using the app’s information as medical or training advice.',
        ],
      },
      { title: '8. Changes and governing law', paragraphs: ['We may update these terms and will tell you in the app before they apply. They are governed by Spanish law. As a consumer you may go to the courts of your place of residence.'] },
    ],
  },
};

export function legalText(doc: LegalDoc, language: string): LegalText {
  return (language.startsWith('es') ? es : en)[doc];
}
