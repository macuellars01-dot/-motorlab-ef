"""Cobertura de acciones básicas. No certifica todas las reglas de la ficha."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
from local_generator import generate_diagram

games = [{'id': '120j-007', 'title': 'El espejo', 'description': 'Nos ponemos de frente al compañero guardando las distancias y deberemos imitar los gestos que haga. el espejo', 'material': 'sin material'}, {'id': '120j-025', 'title': 'Juego De Los 10 Pases', 'description': 'Dos equipos de 6-7 jugadores cada uno. Tienen que conseguir dar 10 pases, sin que la toque o robe el equipo contrario. Así conseguirá un punto el equipo que lo logre. *Para aumentar la dificultad y que todos participen, podemos decir que no vale hacer chicle(devolver la pelota a quien te la ha pasado) y que para conseguir en punto deben tocarla todos los compañeros/as del equipo..', 'material': '1 pelotaa'}, {'id': '120j-116', 'title': 'Pilla banana', 'description': 'Se la queda uno que es el que pilla. Cuando pille a alguien se convierte en banana (tendrá que quedarse quieto, con los brazos en alto y las piernas ligeramente flexionadas). Cuando otro compañero/a le toque podrá seguir corriendo. pilla banana', 'material': 'sin material'}, {'id': 'ocr-00436', 'title': 'Carreras de relevos', 'description': '5. \x07Juego, “Carreras de relevos”: se forman grupos de cuatro', 'material': 'No especificado'}]
expected = {"120j-007":{"reach_right","reach_left"}, "120j-025":{"throw","catch"},
            "120j-116":{"chase","evade"}, "ocr-00436":{"run"}}
assert {g["id"] for g in games} == set(expected)
for game in games:
    result=generate_diagram(game,12)
    scene=result["proposal"]
    assert scene and not result["gaps"] and scene["gameId"]==game["id"],game["id"]
    actions=scene["actions"]
    assert expected[game["id"]] <= {a["action"] for a in actions}, actions
    assert all(0<=a["player"]<len(scene["items"]) and a["from"]<a["to"] for a in actions)
    print("OK",game["id"],game["title"],len(actions),"acciones")
