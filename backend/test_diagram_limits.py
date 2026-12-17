import unittest
from unittest.mock import patch
from ludo_ai import chat


class DiagramLimits(unittest.TestCase):
    def setUp(self):
        self.payload = dict(operation="generate_diagram", students=2,
                            counts=dict(blue=1, red=1, moving=1, goal=1, ball=0),
                            catalog=[dict(id="g1")], prompt="Equipo")
        self.items = [dict(kind="blue", x=40, y=40, path=[dict(x=80,y=40)]),
                      dict(kind="red", x=140,y=40), dict(kind="goal",x=230,y=40)]
        self.response = dict(reply="ok", proposal=dict(format="ludomundo-diagram-v1",
                                                       gameId="g1", items=self.items))

    @patch("providers.generate")
    def test_preflight(self, generate):
        for counts in [dict(blue=2,red=1),dict(moving=3),dict(goal=99),dict(ball=False),dict(other=1)]:
            with self.assertRaises(ValueError):
                chat(dict(self.payload, counts=counts))
        generate.assert_not_called()

    def test_exact_counts(self):
        with patch("providers.generate",return_value=self.response):
            self.assertEqual(chat(self.payload),self.response)

    def test_static_path_is_not_movement(self):
        self.items[0]["path"][0]["x"]=40
        with patch("providers.generate",return_value=self.response),self.assertRaises(ValueError):
            chat(self.payload)

    def test_excluded_item(self):
        self.items.append(dict(kind="ball",x=30,y=60))
        with patch("providers.generate",return_value=self.response),self.assertRaises(ValueError):
            chat(self.payload)

    def test_missing_goal(self):
        self.items.pop()
        with patch("providers.generate",return_value=self.response),self.assertRaises(ValueError):
            chat(self.payload)

    def test_animated_ball_and_still_students(self):
        request = dict(self.payload, animated=True, counts=dict(moving=0, ball=1))
        self.items[0].pop("path")
        ball = dict(kind="ball", x=75, y=75, tx=75, ty=75)
        self.items.append(ball)
        with patch("providers.generate",return_value=self.response):
            with self.assertRaisesRegex(ValueError, "movimiento real"):
                chat(request)
            ball["tx"]=160
            self.assertEqual(chat(request),self.response)

    @patch("providers.generate")
    def test_invalid_animation_type(self, generate):
        with self.assertRaises(ValueError):
            chat(dict(self.payload,animated="false"))
        generate.assert_not_called()
