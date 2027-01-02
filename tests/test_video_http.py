"""Contrato HTTP local de Vídeo. Sin proveedor externo ni escrituras reales."""
import json
import threading
import unittest
from http.client import HTTPConnection
from unittest.mock import patch
from test_pedagogical_persistence import server
import video_ai as v


class VideoHTTP(unittest.TestCase):
    def setUp(self):
        http = server.ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        self.port = http.server_port
        worker = threading.Thread(target=http.serve_forever, kwargs={'poll_interval': .02})
        worker.start()
        self.addCleanup(http.server_close)
        self.addCleanup(worker.join)
        self.addCleanup(http.shutdown)
        db = self.enterContext(patch.object(server.psycopg, 'connect'))
        db.return_value.__enter__.return_value.execute.return_value.fetchall.return_value = []
        self.enterContext(patch('catalog_bridge.full_catalog', return_value={}))
        self.sync = self.enterContext(patch.object(server, 'sync'))
        self.game = dict.fromkeys(v.FIELDS, 'Prueba')
        self.game.update(material='2 balones y 3 chinos', development='El corredor corre al fondo.')
        self.src = dict(kind='youtube', url='https://www.youtube.com/watch?v=abcdefghijk', start=0, end=20)
        self.enterContext(patch.object(v, 'source', return_value=(self.src, None)))
        doc = dict(game=self.game, plan={}, reviewIssue='Falta el regreso', reviewStatus=503,
                   pedagogical=dict(secuencia=[dict(actor='corredor', paso=1, accion='Corre al fondo',
                                                     certeza='observado')]), reply='Parcial')
        self.provider = self.enterContext(patch('providers.generate', return_value=doc))

    def post(self, action, payload, expected):
        conn = HTTPConnection('127.0.0.1', self.port, timeout=5)
        try:
            conn.request('POST','/api/video-ai/'+action,json.dumps(payload),
                         {'Content-Type':'application/json','X-MotorLab-Token':server.TOKEN.decode()})
            response = conn.getresponse()
            data = json.loads(response.read())
            self.assertEqual(response.status, expected, data.get('error'))
            return data
        finally:
            conn.close()

    def test_partial(self):
        draft = self.post('analyze', dict(students=24), 200)
        self.assertIn('503',draft['warning'])
        self.assertEqual(draft['objects'],[])
        draft.update(incomplete=False,reviewed=True)
        for action in ('commit','preview'):
            with self.subTest(action=action):
                self.assertIn('incompleta',self.post(action,draft,400)['error'])
        self.sync.assert_not_called()
        self.provider.assert_called_once()

    def test_corrected(self):
        draft = self.post('analyze', dict(students=24), 200)
        draft.update(plan=v.retrieval_plan(24,2,3))
        preview = self.post('preview',draft,200)
        self.post('commit',dict(draft,reviewed=False),400)
        self.sync.assert_not_called()
        result = self.post('commit',dict(draft,reviewed=True),200)
        self.sync.assert_called_once()
        game,scene = self.sync.call_args.args[0]
        self.assertEqual(scene['data']['gameId'],game['id'])
        self.assertEqual(result['representation'],scene['data']['id'])
        self.assertEqual(preview['objects'],scene['data']['objects'])
        self.assertEqual(scene['data']['duration'],16)
        self.provider.assert_called_once()
