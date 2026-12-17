"""Read-only readiness probe inside the app container."""
from http.client import HTTPConnection
import os
import sys


def ready():
    connection = HTTPConnection("127.0.0.1", 8090, timeout=3)
    try:
        # This authenticated endpoint consults both accounting tables without
        # sending requests to a provider or retrieving the private catalogue.
        connection.request("GET", "/api/usage", headers={"X-MotorLab-Token":os.environ["MOTORLAB_TOKEN"]})
        return connection.getresponse().status == 200
    except (OSError, KeyError):
        return False
    finally:
        connection.close()


if __name__ == "__main__":
    sys.exit(0 if ready() else 1)
