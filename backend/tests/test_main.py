import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from uuid import UUID
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.main import app, create_app


class ImportEndpointTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.database_env = patch.dict(
            os.environ,
            {"CATALOG_DATABASE_PATH": str(Path(self.temp_dir.name) / "catalog.db")},
        )
        self.database_env.start()
        self.client = TestClient(app)

    def tearDown(self) -> None:
        self.database_env.stop()
        self.temp_dir.cleanup()

    def test_health_route_remains_available(self) -> None:
        response = self.client.get("/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_valid_token_returns_operation_id_without_exposing_token(self) -> None:
        token = "test-import-token"
        snapshot = {
            "productos": [
                {
                    "codigo": "PROD-001",
                    "nombre": "Alfajor",
                    "categoria": "Almacén",
                    "precio": 6500.00,
                    "stock": 24,
                    "imagen_url": "prod-001.jpg",
                    "vigente": True,
                }
            ]
        }

        with patch.dict(os.environ, {"IMPORT_API_TOKEN": token}):
            response = self.client.post(
                "/imports",
                headers={"Authorization": f"Bearer {token}"},
                json=snapshot,
            )

        self.assertEqual(response.status_code, 202)
        body = response.json()
        self.assertEqual(body["status"], "received")
        UUID(body["operation_id"])
        self.assertNotIn(token, response.text)

    def test_missing_or_invalid_token_is_rejected(self) -> None:
        with patch.dict(os.environ, {"IMPORT_API_TOKEN": "configured-token"}):
            missing_token_response = self.client.post(
                "/imports", json={"productos": []}
            )
            invalid_token_response = self.client.post(
                "/imports",
                headers={"Authorization": "Bearer wrong-token"},
                json={"productos": []},
            )

        self.assertEqual(missing_token_response.status_code, 401)
        self.assertEqual(invalid_token_response.status_code, 401)

    def test_missing_server_token_configuration_fails_closed(self) -> None:
        with patch.dict(os.environ, {"IMPORT_API_TOKEN": ""}):
            response = self.client.post(
                "/imports",
                headers={"Authorization": "Bearer any-token"},
                json={"productos": []},
            )

        self.assertEqual(response.status_code, 503)

    def test_catalog_cors_allows_only_the_configured_origin(self) -> None:
        product = {
            "codigo": "PROD-001",
            "nombre": "Alfajor de Dulce de Leche x6",
            "categoria": "Panadería y Pastelería",
            "precio": 6500,
            "stock": 24,
            "vigente": True,
        }
        with patch.dict(
            os.environ,
            {
                "CATALOG_DATABASE_PATH": str(
                    Path(self.temp_dir.name) / "cors-catalog.db"
                ),
                "CORS_ALLOWED_ORIGINS": "https://shop.example",
            },
        ):
            client = TestClient(create_app())
            publish_response = client.post(
                "/catalog/versions",
                json={"products": [product]},
            )
            allowed = client.get(
                "/catalog",
                headers={"Origin": "https://shop.example"},
            )
            denied = client.get(
                "/catalog",
                headers={"Origin": "https://untrusted.example"},
            )
            client.close()

        self.assertEqual(publish_response.status_code, 201)
        self.assertEqual(allowed.status_code, 200)
        self.assertEqual(
            allowed.headers["access-control-allow-origin"],
            "https://shop.example",
        )
        self.assertEqual(denied.status_code, 200)
        self.assertNotIn("access-control-allow-origin", denied.headers)

    def test_cors_configuration_rejects_wildcard_origins(self) -> None:
        with patch.dict(os.environ, {"CORS_ALLOWED_ORIGINS": "https://*.example"}):
            with self.assertRaisesRegex(RuntimeError, "exact origins"):
                create_app()

    def test_import_keeps_external_image_url_without_inspecting_blob_storage(self) -> None:
        token = "test-import-token"
        image_url = "https://images.example.com/product.png"
        snapshot = {
            "productos": [
                {
                    "codigo": "PROD-001",
                    "nombre": "Alfajor de Dulce de Leche x6",
                    "categoria": "Panadería y Pastelería",
                    "precio": 6500,
                    "stock": 24,
                    "imagen_url": image_url,
                    "vigente": True,
                }
            ]
        }
        with (
            patch.dict(
                os.environ,
                {
                    "VERCEL": "1",
                    "DATABASE_URL": "",
                    "IMPORT_API_TOKEN": token,
                    "BLOB_READ_WRITE_TOKEN": "test-blob-token",
                    "VERCEL_BLOB_READ_WRITE_TOKEN": "",
                    "BLOB_STORE_ID": "",
                },
            ),
            patch("backend.main.create_import_operation"),
            patch("vercel.blob.sync.head_blob") as head_blob,
            patch(
                "backend.main.create_and_publish_catalog",
                return_value=SimpleNamespace(version_id=1),
            ) as publish_catalog,
            patch("backend.main.complete_import_operation"),
        ):
            response = self.client.post(
                "/imports",
                headers={"Authorization": f"Bearer {token}"},
                json=snapshot,
            )

        self.assertEqual(response.status_code, 202)
        published_products = publish_catalog.call_args.args[0]
        self.assertEqual(published_products[0].imagen_url, image_url)
        head_blob.assert_not_called()
