// Configuração do GeoUrban SIGWeb
// Lê diretamente do Supabase PostGIS usando a chave pública (anon/publishable) + RLS.

window.SIGWEB_CONFIG = {
  MUNICIPIO_NOME: "Junco do Seridó - PB",
  MUNICIPIO_ID: 1,
  INITIAL_CENTER: [-6.998, -36.712],
  INITIAL_ZOOM: 15,

  // Projeto Supabase (somente chave pública — nunca service_role):
  SUPABASE_URL: "https://opwbnukshgujwbakydhl.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_a9tZEaKAhBMWYQY_uvV1IQ_OjN5LJi8",

  // Tiles XYZ do ortomosaico (servidos junto ao SIGWeb em ./dados/ortomosaico_tiles/):
  ORTHO_TILES_URL: "./dados/ortomosaico_tiles/{z}/{x}/{y}.png",
  ORTHO_MIN_ZOOM: 14,
  ORTHO_MAX_NATIVE_ZOOM: 19,
  ORTHO_MAX_ZOOM: 21,
};
