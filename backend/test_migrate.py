from io import StringIO
from unittest import TestCase
from migrate import prepare, load_snapshot


class Migration(TestCase):
    def test_exact_duplicates_and_media(self):
        record = {"type":"game","id":"original-01","data":{"title":"EF","videoUrl":"https://example.org/v"}}
        result = prepare({"items":[record,record]})
        self.assertEqual(result,[dict(record,version=0)])
        self.assertNotIn("version",record)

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
