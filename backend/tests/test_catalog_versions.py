import os
import tempfile
import unittest
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from unittest.mock import MagicMock, patch
from uuid import UUID

from fastapi.testclient import TestClient

from backend.main import app
from backend.models import Product
from backend.postgres_storage import (
    create_and_publish_catalog as postgres_create_and_publish_catalog,
)
from backend.storage import get_catalog_version, get_published_catalog


class CatalogVersionApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temp_dir.name) / "catalog.db"
        self.database_env = patch.dict(
            "os.environ",
            {"CATALOG_DATABASE_PATH": str(self.database_path)},
        )
        self.database_env.start()
        self.client = TestClient(app)

    def tearDown(self) -> None:
        self.database_env.stop()
        self.temp_dir.cleanup()

    @staticmethod
    def sample_product(**overrides: object) -> dict[str, object]:
        product: dict[str, object] = {
            "codigo": "PROD-001",
            "nombre": "Alfajor de Dulce de Leche x6",
            "categoria": "Panadería y Pastelería",
            "precio": 6500.00,
            "stock": 24,
            "vigente": True,
        }
        product.update(overrides)
        return product

    def test_post_publishes_catalog_and_keeps_previous_snapshots(self) -> None:
        first_response = self.client.post(
            "/catalog/versions",
            json={"products": [self.sample_product()]},
        )

        self.assertEqual(first_response.status_code, 201)
        first_version = first_response.json()
        self.assertEqual(first_version["version_id"], 1)
        self.assertIsNone(first_version["products"][0]["imagen_url"])

        second_response = self.client.post(
            "/catalog/versions",
            json={
                "products": [
                    self.sample_product(nombre="Alfajor actualizado")
                ]
            },
        )

        self.assertEqual(second_response.status_code, 201)
        self.assertEqual(second_response.json()["version_id"], 2)

        # Each storage call opens a new connection to the same file-backed database.
        published = get_published_catalog(self.database_path)
        previous = get_catalog_version(1, self.database_path)
        self.assertIsNotNone(published)
        self.assertEqual(published.version_id, 2)
        self.assertEqual(published.products[0].nombre, "Alfajor actualizado")
        self.assertIsNotNone(previous)
        self.assertEqual(previous.products[0].nombre, "Alfajor de Dulce de Leche x6")

    def test_get_catalog_returns_the_published_version_and_image_reference(self) -> None:
        product = self.sample_product(imagen_url="prod-001.jpg", vigente=False)
        published_response = self.client.post(
            "/catalog/versions",
            json={"products": [product]},
        )

        response = self.client.get("/catalog")

        self.assertEqual(response.status_code, 200)
        catalog = response.json()
        self.assertEqual(catalog["version_id"], published_response.json()["version_id"])
        self.assertEqual(catalog["created_at"], published_response.json()["created_at"])
        self.assertEqual(len(catalog["products"]), 1)
        self.assertEqual(
            catalog["products"][0],
            {
                "codigo": "PROD-001",
                "nombre": "Alfajor de Dulce de Leche x6",
                "categoria": "Panadería y Pastelería",
                "precio": "6500.0",
                "stock": 24,
                "imagen_url": "prod-001.jpg",
                "vigente": False,
            },
        )
        openapi = self.client.get("/openapi.json").json()
        catalog_read_contract = openapi["paths"]["/catalog"]["get"]["responses"]
        self.assertIn("content", catalog_read_contract["200"])
        self.assertIn("404", catalog_read_contract)

    def test_get_catalog_returns_not_found_when_no_version_is_published(self) -> None:
        response = self.client.get("/catalog")

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["detail"], "No catalog has been published")

    def test_vercel_uses_postgres_adapter_when_database_url_is_configured(self) -> None:
        with (
            patch.dict(os.environ, {"DATABASE_URL": "postgresql://unused"}),
            patch(
                "backend.postgres_storage.get_published_catalog",
                return_value=None,
            ) as postgres_read,
        ):
            result = get_published_catalog()

        self.assertIsNone(result)
        postgres_read.assert_called_once_with()

    def test_vercel_fails_closed_without_a_database_url(self) -> None:
        with patch.dict(
            os.environ,
            {"VERCEL": "1", "DATABASE_URL": ""},
        ):
            with self.assertRaisesRegex(RuntimeError, "DATABASE_URL"):
                get_published_catalog()

    def test_postgres_catalog_insert_uses_connection_cursor(self) -> None:
        created_at = datetime.now(timezone.utc)
        product = Product(
            codigo="PROD-001",
            nombre="Alfajor de Dulce de Leche x6",
            categoria="Panadería y Pastelería",
            precio=Decimal("6500"),
            stock=24,
            imagen_url=None,
            vigente=True,
        )
        connection = MagicMock(spec=["execute", "cursor"])
        cursor = MagicMock(spec=["executemany"])
        cursor_context = MagicMock()
        cursor_context.__enter__.return_value = cursor
        connection.cursor.return_value = cursor_context

        version_result = MagicMock()
        version_result.fetchone.return_value = {
            "version_id": 4,
            "created_at": created_at,
        }
        products_result = MagicMock()
        products_result.fetchall.return_value = [
            {
                "codigo": product.codigo,
                "nombre": product.nombre,
                "categoria": product.categoria,
                "precio": "6500",
                "stock": product.stock,
                "imagen": None,
                "vigente": True,
            }
        ]
        connection.execute.side_effect = [
            version_result,
            MagicMock(),
            products_result,
        ]
        connection_context = MagicMock()
        connection_context.__enter__.return_value = connection

        with patch(
            "backend.postgres_storage._connect",
            return_value=connection_context,
        ):
            published = postgres_create_and_publish_catalog([product])

        self.assertEqual(published.version_id, 4)
        self.assertEqual(published.products[0].codigo, "PROD-001")
        cursor.executemany.assert_called_once()

    def test_invalid_product_fields_are_rejected(self) -> None:
        invalid_fields = (
            ("codigo", "prod-001"),
            ("nombre", "Ab"),
            ("categoria", "AB"),
            ("precio", 0),
            ("stock", -1),
            ("imagen_url", "foto.gif"),
            ("imagen", "https://images.example.com/legacy.jpg"),
            ("vigente", "SI"),
        )

        for field, value in invalid_fields:
            with self.subTest(field=field):
                response = self.client.post(
                    "/catalog/versions",
                    json={"products": [self.sample_product(**{field: value})]},
                )
                self.assertEqual(response.status_code, 422)

        self.assertIsNone(get_published_catalog(self.database_path))

    def test_duplicate_product_codes_in_a_snapshot_are_rejected(self) -> None:
        response = self.client.post(
            "/catalog/versions",
            json={
                "products": [
                    self.sample_product(),
                    self.sample_product(nombre="Otro producto"),
                ]
            },
        )

        self.assertEqual(response.status_code, 422)
        self.assertIsNone(get_published_catalog(self.database_path))

    def test_import_validation_errors_identify_sheet_row_and_field(self) -> None:
        token = "test-import-token"
        products = [
            self.sample_product(),
            self.sample_product(stock=-1),
        ]

        with patch.dict(os.environ, {"IMPORT_API_TOKEN": token}):
            response = self.client.post(
                "/imports",
                headers={"Authorization": f"Bearer {token}"},
                json={"productos": products},
            )

        self.assertEqual(response.status_code, 422)
        errors = response.json()["detail"]["errors"]
        self.assertNotIn("operation_id", response.json())
        self.assertTrue(
            any(error["row"] == 3 and error["field"] == "stock" for error in errors)
        )
        self.assertIsNone(get_published_catalog(self.database_path))

    def test_import_rejects_invalid_image_with_sheet_row_without_publishing(self) -> None:
        token = "test-import-token"
        products = [
            self.sample_product(),
            self.sample_product(
                codigo="PROD-002",
                imagen_url="http://example.com/product.jpg",
            ),
        ]

        with patch.dict(os.environ, {"IMPORT_API_TOKEN": token}):
            response = self.client.post(
                "/imports",
                headers={"Authorization": f"Bearer {token}"},
                json={"productos": products},
            )

        self.assertEqual(response.status_code, 422)
        errors = response.json()["detail"]["errors"]
        self.assertNotIn("operation_id", response.json())
        self.assertTrue(
            any(error["row"] == 3 and error["field"] == "imagen_url" for error in errors)
        )
        self.assertIsNone(get_published_catalog(self.database_path))

    def test_import_publishes_case_insensitive_image_filenames(self) -> None:
        token = "test-import-token"
        products = [
            self.sample_product(imagen_url="Foto-Producto.JPEG", vigente=False),
        ]

        with patch.dict(os.environ, {"IMPORT_API_TOKEN": token}):
            response = self.client.post(
                "/imports",
                headers={"Authorization": f"Bearer {token}"},
                json={"productos": products},
            )

        self.assertEqual(response.status_code, 202)
        published = self.client.get("/catalog").json()
        self.assertEqual(published["products"][0]["imagen_url"], "Foto-Producto.JPEG")
        self.assertIs(published["products"][0]["vigente"], False)

    def test_import_publishes_three_valid_products(self) -> None:
        token = "test-import-token"
        products = [
            self.sample_product(imagen_url=None, vigente=True),
            self.sample_product(
                codigo="PROD-002",
                nombre="Mermelada de frutilla",
                imagen_url="https://images.example.com/product-002.png",
                vigente=False,
            ),
            self.sample_product(
                codigo="PROD-003",
                nombre="Galletas de avena",
                imagen_url="Producto-003.WEBP",
                vigente=True,
            ),
        ]

        with patch.dict(os.environ, {"IMPORT_API_TOKEN": token}):
            response = self.client.post(
                "/imports",
                headers={"Authorization": f"Bearer {token}"},
                json={"productos": products},
            )
            operation = self.client.get(
                f"/imports/{response.json()['operation_id']}",
                headers={"Authorization": f"Bearer {token}"},
            )

        self.assertEqual(response.status_code, 202)
        self.assertEqual(operation.status_code, 200)
        self.assertEqual(operation.json()["status"], "published")
        published = self.client.get("/catalog").json()["products"]
        self.assertEqual(len(published), 3)
        self.assertEqual(
            [product["imagen_url"] for product in published],
            [
                None,
                "https://images.example.com/product-002.png",
                "Producto-003.WEBP",
            ],
        )
        self.assertEqual(
            [product["vigente"] for product in published],
            [True, False, True],
        )

    def test_duplicate_import_codes_report_each_sheet_row(self) -> None:
        token = "test-import-token"
        products = [
            self.sample_product(),
            self.sample_product(nombre="Otro producto", precio=0),
        ]

        with patch.dict(os.environ, {"IMPORT_API_TOKEN": token}):
            response = self.client.post(
                "/imports",
                headers={"Authorization": f"Bearer {token}"},
                json={"productos": products},
            )

        self.assertEqual(response.status_code, 422)
        errors = response.json()["detail"]["errors"]
        duplicate_code_errors = [
            error
            for error in errors
            if error["field"] == "codigo" and "duplicado" in error["message"]
        ]
        self.assertEqual([error["row"] for error in duplicate_code_errors], [2, 3])
        self.assertTrue(
            any(error["row"] == 3 and error["field"] == "precio" for error in errors)
        )
        self.assertIsNone(get_published_catalog(self.database_path))

    def test_valid_import_returns_operation_id_without_exposing_token(self) -> None:
        token = "test-import-token"
        with patch.dict(os.environ, {"IMPORT_API_TOKEN": token}):
            response = self.client.post(
                "/imports",
                headers={"Authorization": f"Bearer {token}"},
                json={"productos": [self.sample_product()]},
            )

        self.assertEqual(response.status_code, 202)
        body = response.json()
        self.assertEqual(body["status"], "received")
        operation_id = UUID(body["operation_id"])
        self.assertNotIn(token, response.text)

        with patch.dict(os.environ, {"IMPORT_API_TOKEN": token}):
            operation_response = self.client.get(
                f"/imports/{operation_id}",
                headers={"Authorization": f"Bearer {token}"},
            )

        self.assertEqual(operation_response.status_code, 200)
        operation = operation_response.json()
        self.assertEqual(operation["status"], "published")
        self.assertEqual(operation["version_id"], 1)
        self.assertIsNone(operation["message"])
        self.assertEqual(self.client.get("/catalog").json()["version_id"], 1)

    def test_failed_publication_is_queryable_with_actionable_message(self) -> None:
        token = "test-import-token"
        with (
            patch.dict(os.environ, {"IMPORT_API_TOKEN": token}),
            patch(
                "backend.main.create_and_publish_catalog",
                side_effect=OSError("database unavailable"),
            ),
        ):
            response = self.client.post(
                "/imports",
                headers={"Authorization": f"Bearer {token}"},
                json={"productos": [self.sample_product()]},
            )

        self.assertEqual(response.status_code, 202)
        operation_id = response.json()["operation_id"]
        with patch.dict(os.environ, {"IMPORT_API_TOKEN": token}):
            operation_response = self.client.get(
                f"/imports/{operation_id}",
                headers={"Authorization": f"Bearer {token}"},
            )

        self.assertEqual(operation_response.status_code, 200)
        operation = operation_response.json()
        self.assertEqual(operation["status"], "failed")
        self.assertIn("antes de volver a enviar", operation["message"])
        self.assertIsNone(operation["version_id"])
        self.assertIsNone(get_published_catalog(self.database_path))

    def test_import_status_requires_authentication_and_unknown_id_is_not_found(self) -> None:
        token = "test-import-token"
        with patch.dict(os.environ, {"IMPORT_API_TOKEN": token}):
            response = self.client.post(
                "/imports",
                headers={"Authorization": f"Bearer {token}"},
                json={"productos": [self.sample_product()]},
            )
            operation_id = response.json()["operation_id"]
            missing_token = self.client.get(f"/imports/{operation_id}")
            unknown_operation = self.client.get(
                f"/imports/{UUID(int=0)}",
                headers={"Authorization": f"Bearer {token}"},
            )

        self.assertEqual(missing_token.status_code, 401)
        self.assertEqual(unknown_operation.status_code, 404)

    def test_import_requires_configured_valid_bearer_token(self) -> None:
        with patch.dict(os.environ, {"IMPORT_API_TOKEN": "configured-token"}):
            missing_token = self.client.post(
                "/imports", json={"productos": [self.sample_product()]}
            )
            invalid_token = self.client.post(
                "/imports",
                headers={"Authorization": "Bearer wrong-token"},
                json={"productos": [self.sample_product()]},
            )

        self.assertEqual(missing_token.status_code, 401)
        self.assertEqual(invalid_token.status_code, 401)

        with patch.dict(os.environ, {"IMPORT_API_TOKEN": ""}):
            unconfigured = self.client.post(
                "/imports",
                headers={"Authorization": "Bearer any-token"},
                json={"productos": [self.sample_product()]},
            )

        self.assertEqual(unconfigured.status_code, 503)

    def test_supported_images_and_blank_image_are_accepted(self) -> None:
        image_values = (
            ("prod-001.jpg", "prod-001.jpg"),
            ("Foto-Producto.JPEG", "Foto-Producto.JPEG"),
            (
                "https://example.com/products/prod-001.png",
                "https://example.com/products/prod-001.png",
            ),
            ("", None),
        )

        for image, expected in image_values:
            with self.subTest(image=image):
                response = self.client.post(
                    "/catalog/versions",
                    json={"products": [self.sample_product(imagen_url=image)]},
                )
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json()["products"][0]["imagen_url"], expected)

    def test_health_check_remains_available(self) -> None:
        response = self.client.get("/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})


if __name__ == "__main__":
    unittest.main()
