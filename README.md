# GeoUrban SIGWeb — Junco do Seridó

Interface WebGIS em **Leaflet** com controle de camadas, **Google Satélite**, **Ortomosaico**, **Curvas de Nível**, **Quadras**, **Logradouros**, **Lotes**, **Drenagem**, **Tabela de Atributos** e **Pesquisa instantânea**.

## Como abrir

1. Execute [`iniciar_sigweb.bat`](iniciar_sigweb.bat) (ou rode `python -m http.server 8080` nesta pasta).
2. Acesse `http://localhost:8080`.

## Conectar ao Supabase (PostGIS)

1. Execute o SQL `GeoUrbanAI/docs/supabase_schema.sql` no SQL Editor do Supabase.
2. No QGIS, sincronize suas camadas com o algoritmo **`05 — Sincronizar Camada com Supabase (PostGIS)`**.
3. Preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY` em [`js/config.js`](js/config.js).
