from io import StringIO
from unittest import TestCase
from migrate import prepare, load_snapshot


class Migration(TestCase):
    def test_exact_duplicates_and_media(self):
        record = {"type":"game","id":"original-01","data":{"title":"EF","videoUrl":"https://example.org/v"}}
        result = prepare({"items":[record,record]})
        self.assertEqual(result,[dict(record,version=0)])
        self.assertNotIn("version",record)

    def test_missing_envelope_dates_preserve_source(self):
        for kind in ("game", "session", "unit"):
            row = dict(type=kind, id="a", deleted=False, data={"id":"a"})
            result, = prepare({"items":[row, row]})
            self.assertEqual(result["updatedAt"], "1970-01-01T00:00:00.000Z")
            self.assertNotIn("updatedAt", row)
            self.assertNotIn("updatedAt", row["data"])
            row["data"]["updatedAt"] = "2021-06-01T12:15:00Z"
            self.assertEqual(prepare({"items":[row]})[0]["updatedAt"], row["data"]["updatedAt"])
            self.assertIsNone(prepare({"items":[dict(row, updatedAt=None)]})[0]["updatedAt"])
            self.assertNotIn("updatedAt", prepare({"items":[dict(row, deleted=True, data=None)]})[0])

    def test_variant_same_id(self):
        a = dict(type="unit",id="u",data={"name":"A"})
        with self.assertRaises(ValueError):
            prepare({"items":[a,dict(a,data={"name":"B"})]})

    def test_unknown_fields(self):
        with self.assertRaises(ValueError):
            prepare({"items":[dict(id="a",type="unit",unknown=1)]})

    def test_duplicate_json_keys(self):
        for raw in ('{"items":[],"items":[]}', '{"items":[{"data":{"id":1,"id":2}}]}'):
            with self.assertRaises(ValueError):
                load_snapshot(StringIO(raw))

    def test_boolean_is_not_a_number(self):
        record = dict(type="unit", id="u", data={"flags":[True]})
        with self.assertRaises(ValueError):
            prepare({"items":[record, dict(record, data={"flags":[1]})]})

    def test_field_order_does_not_duplicate(self):
        a = dict(type="unit", id="u", data={"a":1,"b":2})
        b = dict(a, data={"b":2,"a":1})
        self.assertEqual(len(prepare({"items":[a,b]})), 1)


class References(TestCase):
    def test_batch_catalog_and_destination(self):
        from migrate import check_references
        rows = [
            dict(type="unit", id="u", deleted=False, data=dict(sessionOrder=["s"])),
            dict(type="session", id="s", deleted=False,
                 data=dict(unitId="u", games=["base", {"id":"custom"}, "remote"])),
            dict(type="game", id="custom", deleted=False, data={}),
            dict(type="studio-representation", id="studio:r", deleted=False, data={}),
        ]
        check_references(rows, [dict(type="game", id="remote", deleted=False)], {"base"})

    def test_deleted_and_missing_private_references(self):
        from contextlib import redirect_stdout
        import json
        from migrate import check_references
        rows = [
            dict(type="unit", id="u", deleted=False, data=dict(sessionOrder=["old"])),
            dict(type="session", id="s", deleted=False,
                 data=dict(unitId="private", games=["private"]*30)),
            dict(type="diagram", id="diagram:private", deleted=False, data=dict(gameId="private")),
            dict(type="studio-representation", id="studio:r", deleted=False, data=dict(gameId="private")),
            dict(type="session", id="old", deleted=True, data=None)
        ]
        output = StringIO()
        with redirect_stdout(output), self.assertRaises(ValueError):
            check_references(rows, [], set())
        report = json.loads(output.getvalue())
        self.assertEqual(report["missing_references"], 34)
        self.assertEqual(len(report["issues"]), 20)
        self.assertNotIn("private", output.getvalue())


class PairMigration(TestCase):
    def test_positions_and_privacy(self):
        from migrate import combine
        a = dict(type="game", id="private-id", data=dict(favorite=True))
        b = dict(a, data=dict(favorite=1))
        other = dict(a, type="session")
        report, _ = combine([dict(items=[other, other, a]), dict(items=[b, other])])
        self.assertEqual(report["issues"], [dict(alpha=3, beta=1)])
        self.assertEqual(report["shared"], 1)
        self.assertNotIn("private", str(report))
        self.assertNotIn("favorite", str(report))

    def test_pair_requires_two_valid_sources(self):
        from migrate import combine
        a = dict(items=[dict(type="game", id="a", data={})])
        for sources in ([a], [a, a, a], [a, {}], [a, dict(items=[])]):
            with self.assertRaises(ValueError):
                combine(sources)


class OriginalServer(TestCase):
    def test_two_dates_and_empty_tombstone(self):
        from migrate import motorlab
        server = "2026-03-20T14:00:00+00:00"
        client = "2026-03-20T13:59:55.000Z"
        row = dict(id="a", type="game", data={"id":"a","updatedAt":client}, updatedAt=server, deleted=False)
        deleted = dict(row, id="b", type="session", deleted=True, data={})
        converted, tomb = motorlab(dict(items=[row,deleted]))["items"]
        self.assertEqual(converted["data"]["motorlabUpdatedAt"], server)
        self.assertEqual(converted["updatedAt"], client)
        self.assertNotIn("motorlabUpdatedAt", row["data"])
        self.assertIsNone(tomb["data"])
        with self.assertRaises(ValueError):
            motorlab(dict(items=[dict(row,data=converted["data"])]))

    def test_alpha_snapshot_comparison(self):
        from pathlib import Path
        from catalog_bridge import full_catalog
        from migrate import rc45
        folder = Path(__file__).resolve().parents[1]/"data"
        a,b = list(full_catalog(folder).values())[:2]
        new = dict(id="original-private",title="Nueva")
        source = dict(games=[a,dict(b,title="Variante"),new],sessions=[],units=[])
        report,batch = rc45(source,folder)
        self.assertEqual((report["same"],report["changed"],report["additional"]),(1,1,1))
        self.assertEqual(report["review_positions"],[2])
        self.assertNotIn("private",str(report))
        self.assertEqual([r["id"] for r in prepare(batch)], [b["id"],new["id"]])
        with self.assertRaises(ValueError):
            rc45(dict(source,games=[a,a]),folder)

    def test_display_defaults_and_cleaned_description(self):
        from migrate import rc45_display_match
        base = dict(id="j6a12-1", title="Juego", visibility="visible",
                    description="Texto previo\nDesarrollo: Salta  alto\nRegla: Para\nVariantes: Gira")
        card = dict(id=base["id"], title="Juego", manual=False, videoUrl="", videoFilename="",
                    imageUrls=[], needsReview=False,
                    description="Desarrollo: Salta alto Reglas: Para Variantes: Gira")
        self.assertTrue(rc45_display_match(base,card))
        for change in [dict(manual=0),dict(needsReview=True),dict(videoUrl="video.mp4"),
                       dict(imageUrls=["images/test.jpg"]),dict(description="Cambio"),
                       dict(title="Otro"),dict(custom="contenido")]:
            self.assertFalse(rc45_display_match(base,{**card,**change}))
        self.assertFalse(rc45_display_match(base,dict(id=base["id"],title="Juego")))
