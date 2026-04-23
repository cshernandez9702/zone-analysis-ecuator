# Zone Analysis Ecuador

Conjunto de scripts funcionales para análisis georreferencial de zonas en Ecuador, pensado para evaluar ubicación de cajeros o puntos financieros.

## Scripts

1. `competencia_comercios.js`
   - Extrae bancos, ATMs, money transfer y comercios cercanos.

2. `accesibilidad_vial.js`
   - Extrae vías, paradas de bus y parqueos cercanos.

3. `trafico_proxy.js`
   - Estima tiempos de viaje por rutas como proxy de tráfico.

4. `poblacion_densidad.js`
   - Calcula un proxy de densidad / actividad urbana.

5. `uso_suelo.js`
   - Extrae landuse, amenities y leisure como señales de uso de suelo.

## Prueba

Todos los scripts fueron probados con `Quito, Ecuador` y devolvieron datos reales.

## Uso

Ejemplo:

```bash
node competencia_comercios.js "Quito, Ecuador"
```

Cada script escribe además un archivo `.result.json` con la salida.
