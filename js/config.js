// =====================================================================
//  Configuración de la app 5amClub Cañadas
//  Sin SUPABASE_URL la app arranca en "modo demo" con datos de ejemplo
//  guardados solo en este dispositivo.
// =====================================================================
window.APP_CONFIG = {
  SUPABASE_URL: "https://jdvqnjdgyjfswbeggfff.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_9b6ZES2dTH4ueYTF9hEo5A_D9zrIDck",   // clave "publishable" de Supabase (es pública, no es secreta)

  CLUB: "5amClub Cañadas",
  COACH: "Emilio",
  PHONE: "+52 33 3410 0669",
  PHONE_WA: "523334100669",
  EMAIL: "emilio88@gmx.net",
  PLACE: "Las Cañadas, Zapopan",

  // Pago de arranque: quien sea aceptado antes de la siguiente fecha de pago
  // ya queda "al corriente" hasta este día (último viernes pagado). Vacío = desactivado.
  PREPAGO_HASTA: "2026-12-18",

  // Datos para transferencia: los miembros los ven en Perfil → Pagos
  PAY_CLABE: "012320015252946808",       // 18 dígitos
  PAY_BANK: "BBVA",        // ej. "BBVA"
  PAY_HOLDER: "Emilio Campos Carrazana",      // titular de la cuenta
  PAY_PRICE: 1200         // precio del paquete en MXN (0 = no mostrar)
};
