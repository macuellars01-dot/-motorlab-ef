import hashlib
import importlib.util
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

spec=importlib.util.spec_from_file_location("updater",Path(__file__).resolve().parents[1]/"scripts/actualizar-studio3d-prueba.py")
u=importlib.util.module_from_spec(spec);spec.loader.exec_module(u)

class UpdateTest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        base=Path(self.temp.name).resolve(strict=True)
        self.root=base/"studio3d-prueba.test"/u.PROJECT
        self.root.mkdir(parents=True)
        for name in u.FILES:
            p=self.root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text("original")
        (self.root/".env").write_text("private configuration")
        (self.root/".env").chmod(0o600)
        (self.root/"compose.yaml").write_text("original compose")
        self.archive=base/"package.zip"
        with zipfile.ZipFile(self.archive,"w") as z:
            for name in u.FILES:z.writestr("ludomundo/"+name,"updated")
        self.digest=hashlib.sha256(self.archive.read_bytes()).hexdigest()
        self.app={"Config":{"Labels":{"com.docker.compose.project":u.PROJECT,"com.docker.compose.service":"app","com.docker.compose.project.working_dir":str(self.root),"com.docker.compose.project.config_files":str(self.root/"compose.yaml")},"Image":u.PROJECT+"-app"},"State":{"Health":{"Status":"healthy"}},"HostConfig":{"PortBindings":{"8090/tcp":[{"HostIp":"127.0.0.1","HostPort":"18767"}]}},"Image":"sha256:original"}
        self.db={"Config":{"Labels":{"com.docker.compose.project":u.PROJECT,"com.docker.compose.service":"db"}},"State":{"Health":{"Status":"healthy"}},"Id":"unchanged-db"}
        self.calls=[]
        self.fail=False
        for p in (patch.object(u,"ROOT_PREFIX",str(base/"studio3d-prueba.")),patch.object(u,"inspect",side_effect=lambda n:self.app if n==u.APP else self.db),patch.object(u,"run",side_effect=self.run_fake),patch.object(sys,"argv",["updater",str(self.archive),self.digest]),patch.dict(os.environ,{},clear=True)):
            p.start();self.addCleanup(p.stop)
    def run_fake(self,*args,capture=False):
        self.calls.append(args)
        if args[:3]==("docker","context","inspect"):return "unix:///var/run/docker.sock"
        if self.fail and "build" in args:raise subprocess.CalledProcessError(1,args)
        return ""
    def test_success(self):
        u.main()
        self.assertTrue(all((self.root/n).read_text()=="updated" for n in u.FILES))
        self.assertEqual((self.root/".env").read_text(),"private configuration")
        self.assertEqual((self.root/"compose.yaml").read_text(),"original compose")
        self.assertTrue(all("--no-deps" in c and c[-1]=="app" for c in self.calls if "up" in c))
    def test_rollback(self):
        self.fail=True
        with self.assertRaises(subprocess.CalledProcessError):u.main()
        self.assertTrue(all((self.root/n).read_text()=="original" for n in u.FILES))
        self.assertTrue(any(c[:3]==("docker","image","tag") for c in self.calls))
    def test_wrong_project_refused(self):
        self.app["Config"]["Labels"]["com.docker.compose.project"]="ludomundo-final"
        with self.assertRaises(RuntimeError):u.main()
        self.assertFalse(any("build" in c or "up" in c for c in self.calls))
        self.assertTrue(all((self.root/n).read_text()=="original" for n in u.FILES))
if __name__=="__main__":
    unittest.main()
