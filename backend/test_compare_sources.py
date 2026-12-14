import json
from unittest import TestCase
from compare_sources import compare


class Sources(TestCase):
    def test_overlap_conflict_and_legacy_deletions(self):
        def row(key, value=True, deleted=False):
            return dict(type="game",id=key,data={"id":key,"favorite":value},deleted=deleted)
        alpha=dict(games=[row(k)["data"] for k in ("secret","same","gone","different")],sessions=[],units=[])
        old=dict(items=[row("same"),row("gone",deleted=True),row("different",1),
                        row("old"),row("shared"),row("deleted",deleted=True)])
        beta=dict(items=[row("shared"),row("beta"),row("same")])
        r=compare(alpha,old,beta)
        self.assertEqual(r["pendientes"],6)
        self.assertEqual([r[k] for k in ("soloAlpha","soloMotorLab","soloBeta","coincidencias",
                         "bajasSinActivo","variantes","bajasEnConflicto","adicionalCompartido")],[1]*8)
        self.assertNotIn("secret",json.dumps(r))

    def test_only_historical_deletion_requires_review(self):
        alpha = dict(games=[], sessions=[], units=[])
        deleted = dict(type="session", id="old-session", data=None, deleted=True)
        report = compare(alpha, dict(items=[deleted]), dict(items=[deleted]))
        self.assertEqual(report["bajasSinActivo"], 1)
        self.assertEqual(report["pendientes"], 1)

    def test_empty_and_duplicate(self):
        empty=dict(items=[])
        alpha=dict(games=[],sessions=[],units=[])
        self.assertEqual(compare(alpha,empty,empty)["pendientes"],0)
        alpha["sessions"]=[{"id":"s"}]*2
        with self.assertRaises(ValueError):
            compare(alpha,empty,empty)
