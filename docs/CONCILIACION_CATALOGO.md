# Conciliación histórica de la ludoteca (Fase 3)

Comprobación de solo lectura ejecutada sobre `ludomundo-antigravity-desarrollo` usando `backend/catalog_bridge.py:full_catalog(Path("data"))` y el historial Git de `data/games.json`. No se ha eliminado ni alterado ningún registro.

## Recuentos verificados
| Fuente | Registros | IDs únicos | Diferencia respecto a `full_catalog` |
|---|---:|---:|---|
| `data/games.json` (base) | 2477 | 2477 | Base antes de aplicar parches de `data/catalog-read-order.json` |
| `full_catalog(data)` (75 ficheros JSON) | **2724** | **2724** | **1157** con `needsReview=True`, 0 eliminaciones |
| Git `14e6168` (`2026-10-03`) | 2517 | 2517 | 40 IDs ausentes — **todos** `needsReview=True` (OCR ya documentados en `STATUS.md`) |
| Git `39282d5` (`2026-09-30`) | 2127 | 2127 | 245 IDs ausentes — **todos** `needsReview=True` |
| Git `603353f` (`2026-10-04`) | 1068 | 1068 | 0 IDs ausentes |
| Git `49bd271` (`2026-10-04`) | 2477 | 2477 | 0 IDs ausentes |

## Duplicados detectados (informativo, NO eliminados)
- En `data/games.json` base: **24** títulos normalizados repetidos (66 filas).
- En `full_catalog(data)`: **130** títulos normalizados repetidos (306 registros), p. ej.: `el espejo` (5 variantes), `los diez pases` (5), `la cadena` (4), `pelota sentada` (4), `el ciempiés` (3) y cabeceras OCR (`real`, 12).
- **Criterio de conservación:** se mantienen todos los IDs distintos. La revisión humana sigue disponible en `Comparar-RC45.html` y en la biblioteca sin borrado automático.

## Nota sobre los 2876 históricos de RC45 / NAS
- No existe ningún `data/games.json` de 2876 filas en Git (verificado en `STATUS.md`). La diferencia de +152 registros procede de altas privadas en la copia Alpha del usuario (`STATUS.md:289`: *Alpha 2876 = 2724 equivalentes + 152 adicionales*).
- Esos datos privados permanecen fuera de Git y se conservan íntegros en las migraciones mediante `backend/migrate.py` (transaccional, solo-adición, comparación SHA-256) y `scripts/backup.sh` + `scripts/verify-restore.sh`.
