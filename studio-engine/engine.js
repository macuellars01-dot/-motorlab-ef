/* LUDO Engine · Núcleo del motor universal de representaciones de EF.
 *
 * Arquitectura modular (fase 1):
 *   rules       — interpretación de las reglas de la ficha
 *   planner     — planificación espacial y temporal (formaciones, vuelos)
 *   actions     — acciones motrices reutilizables (canales, líneas de tiempo)
 *   collective  — comportamiento colectivo (anticipación, recolocación)
 *   kinematics  — cinemática inversa de brazos y manipulación de materiales
 *   collision   — colisiones y restricciones físicas
 *   fidelity    — validación de fidelidad pedagógica
 * La visualización 3D (studio-editor/studio-realistic) consume estos módulos.
 *
 * Cada módulo es puro y verificable sin navegador (node tests) y se expone
 * como window.LudoEngine.<módulo> en el navegador. */
(function(global){
"use strict";
const Engine={version:"1.0.0"};
if(typeof module!=="undefined")module.exports=Engine;
global.LudoEngine=global.LudoEngine||Engine;
})(typeof window!=="undefined"?window:globalThis);
