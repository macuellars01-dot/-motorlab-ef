from unittest import TestCase
from migrate import prepare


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
