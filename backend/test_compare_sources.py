import json
from unittest import TestCase
from compare_sources import compare, select_supplement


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

    def test_select_unambiguous_history_without_overwrite(self):
        stamp = "2026-01-01T00:00:00Z"
        def row(key, *, title="Original", deleted=False, date=stamp, kind="game"):
            return dict(type=kind, id=key, deleted=deleted, updatedAt=date,
                        data=None if deleted else dict(id=key, title=title, favorite=True))
        alpha = dict(games=[dict(id="alpha", title="Actual")], sessions=[], units=[])
        old = dict(items=[row("alpha"), row("old"), row("shared"), row("variant"),
                          row("dated"), row("deleted", deleted=True),
                          row("mixed", deleted=True)])
        beta = dict(items=[row("beta"), row("shared"), row("variant", title="Distinto"),
                           row("dated", date="2026-01-02T00:00:00Z"), row("mixed")])
        report, rows = select_supplement(alpha, old, beta)
        self.assertEqual([r["id"] for r in rows], ["beta", "old", "shared"])
        self.assertTrue(all(r["version"] == 0 and r["updatedAt"] == stamp for r in rows))
        self.assertEqual(report, dict(historicosSeleccionados=3, fechasOMetadatosDistintos=1,
                                      pendientesRevision=5))
        self.assertNotIn("shared", json.dumps(report))
        self.assertEqual(select_supplement(alpha, dict(items=[]), dict(items=[])),
                         (dict(historicosSeleccionados=0, fechasOMetadatosDistintos=0,
                               pendientesRevision=0), []))

    def test_supplement_preserves_both_dates(self):
        alpha = dict(games=[], sessions=[], units=[])
        data = dict(id="old", title="EF", updatedAt="2025-01-01T00:00:00Z")
        source = dict(items=[dict(type="game", id="old", data=data, deleted=False,
                                  updatedAt="2025-01-02T00:00:00Z")])
        report, rows = select_supplement(alpha, source, dict(items=[]))
        self.assertEqual(report["pendientesRevision"], 0)
        self.assertEqual(rows[0]["data"]["motorlabUpdatedAt"], "2025-01-02T00:00:00Z")
        self.assertEqual(rows[0]["updatedAt"], data["updatedAt"])
        self.assertNotIn("motorlabUpdatedAt", data)
