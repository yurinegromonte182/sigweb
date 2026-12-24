// Configuração do GeoUrban SIGWeb
// Para ler diretamente do Supabase PostGIS, preencha SUPABASE_URL e SUPABASE_ANON_KEY.
// Enquanto estiverem vazios, o SIGWeb carrega automaticamente os GeoJSONs locais em ./dados/.

window.SIGWEB_CONFIG = {
  MUNICIPIO_NOME: "Junco do Seridó - PB",
  MUNICIPIO_ID: 1,
  INITIAL_CENTER: [-6.998, -36.712],
  INITIAL_ZOOM: 15,

  // Preencher para conectar ao Supabase (somente chave pública anon - nunca service_role):
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",

  // Tiles XYZ locais do ortomosaico (gerados via gdal2tiles):
  ORTHO_TILES_URL: "./dados/ortomosaico_tiles/{z}/{x}/{y}.png",
  ORTHO_MIN_ZOOM: 14,
  ORTHO_MAX_NATIVE_ZOOM: 19,
  ORTHO_MAX_ZOOM: 21,
};
