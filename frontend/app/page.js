"use client";

import { useEffect, useRef, useState } from "react";

const businessLinks = {
  instagram: "https://example.com/instagram",
};

const categoryIcons = [
  { match: /fiesta/i, icon: "🎄" },
  { match: /almac[eé]n/i, icon: "🛒" },
  { match: /fresc/i, icon: "🥬" },
  { match: /ques|fiambre/i, icon: "🧀" },
  { match: /carn/i, icon: "🥩" },
  { match: /fruta|verdura/i, icon: "🥕" },
  { match: /bebida/i, icon: "🥤" },
  { match: /limpieza|perfumer/i, icon: "🧴" },
  { match: /panader|pasteler/i, icon: "🥖" },
];

function getCategoryIcon(category) {
  return categoryIcons.find(({ match }) => match.test(category))?.icon ?? "🛍️";
}

function getProductImage(product) {
  if (typeof product.imagen !== "string" || product.imagen.trim() === "") {
    return null;
  }

  const image = product.imagen.trim();
  if (/^https:\/\/\S+$/i.test(image)) {
    return image;
  }

  if (/^\/images\/[A-Z0-9-]{3,20}$/.test(image) && image === `/images/${product.codigo}`) {
    return `/api/images/${product.codigo}`;
  }

  return null;
}

function ProductCard({ product }) {
  const [imageFailed, setImageFailed] = useState(false);
  const imageUrl = getProductImage(product);

  return (
    <article className="product-card">
      <div className={`product-image${!imageUrl || imageFailed ? " product-image--empty" : ""}`}>
        {imageUrl && !imageFailed ? (
          <img
            src={imageUrl}
            alt={product.nombre}
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <span className="image-placeholder" aria-hidden="true">
            <span>▧</span>
            <small>Imagen no disponible</small>
          </span>
        )}
      </div>
      <div className="product-details">
        <p className="product-category">{product.categoria}</p>
        <h3>{product.nombre}</h3>
        <p className="product-price">
          {new Intl.NumberFormat("es-AR", {
            style: "currency",
            currency: "ARS",
            maximumFractionDigits: 2,
          }).format(Number(product.precio))}
        </p>
        <p className={`product-stock${product.stock === 0 ? " product-stock--empty" : ""}`}>
          {product.stock > 0 ? `${product.stock} disponibles` : "Agotado"}
        </p>
      </div>
    </article>
  );
}

function LoadingState() {
  return (
    <div className="status-panel" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <p>Cargando catálogo...</p>
    </div>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <div className="status-panel status-panel--error" role="alert">
      <span className="status-icon" aria-hidden="true">!</span>
      <h2>No pudimos cargar el catálogo</h2>
      <p>{message}</p>
      <button className="retry-button" onClick={onRetry}>Reintentar</button>
    </div>
  );
}

export default function HomePage() {
  const [reloadKey, setReloadKey] = useState(0);
  const [catalogState, setCatalogState] = useState({ status: "loading" });
  const [menuOpen, setMenuOpen] = useState(false);
  const menuTriggerRef = useRef(null);
  const menuCloseRef = useRef(null);
  const menuPanelRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadCatalog() {
      setCatalogState({ status: "loading" });
      try {
        const response = await fetch("/api/catalog", { signal: controller.signal });
        if (response.status === 404) {
          setCatalogState({ status: "not-published" });
          return;
        }
        if (!response.ok) {
          throw new Error("La API no está disponible en este momento.");
        }

        const catalog = await response.json();
        if (!Array.isArray(catalog.products)) {
          throw new Error("La respuesta de la API no contiene una lista de productos válida.");
        }

        const products = catalog.products.filter((product) => product?.vigente === true);
        setCatalogState({ status: "ready", products });
      } catch (error) {
        if (error.name !== "AbortError") {
          setCatalogState({
            status: "error",
            message: error.message || "Ocurrió un error inesperado.",
          });
        }
      }
    }

    loadCatalog();
    return () => controller.abort();
  }, [reloadKey]);

  const retry = () => setReloadKey((key) => key + 1);
  const categories = catalogState.status === "ready"
    ? [...new Set(catalogState.products.map((product) => product.categoria))]
    : [];
  const categoriesWithProducts = categories.map((category, index) => ({
    category,
    products: catalogState.products.filter((product) => product.categoria === category),
    id: `categoria-${index}`,
  }));

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    menuCloseRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const focusableElements = menuPanelRef.current?.querySelectorAll(
        'button:not([disabled]), a[href]',
      );
      if (!focusableElements?.length) {
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      menuTriggerRef.current?.focus();
    };
  }, [menuOpen]);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#" aria-label="Inicio del catálogo">
          <span className="brand-mark" aria-hidden="true">C</span>
          <span className="brand-copy">
            <strong>CATÁLOGO</strong>
            <small>PRODUCTOS DE CONFIANZA</small>
          </span>
        </a>
        <p className="header-note">Todo lo que buscás, en un solo lugar</p>
        <button
          ref={menuTriggerRef}
          className="menu-trigger"
          type="button"
          aria-label="Abrir menú"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? "catalog-menu" : undefined}
          onClick={() => setMenuOpen(true)}
        >
          <span />
          <span />
          <span />
        </button>
      </header>

      {menuOpen && (
        <div
          className="menu-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeMenu();
            }
          }}
        >
          <section
            ref={menuPanelRef}
            className="menu-panel"
            id="catalog-menu"
            role="dialog"
            aria-modal="true"
            aria-labelledby="menu-title"
          >
            <div className="menu-panel-header">
              <div>
                <p className="eyebrow menu-eyebrow">Catálogo</p>
                <h2 id="menu-title">Explorá el negocio</h2>
              </div>
              <button
                ref={menuCloseRef}
                className="menu-close"
                type="button"
                aria-label="Cerrar menú"
                onClick={closeMenu}
              >
                ×
              </button>
            </div>

            <div className="menu-content">
              <section className="menu-section" aria-labelledby="menu-categories">
                <h3 id="menu-categories">Categorías</h3>
                {categoriesWithProducts.length > 0 ? (
                  <nav className="menu-category-list" aria-label="Categorías del catálogo">
                    {categoriesWithProducts.map(({ category, id }) => (
                      <a
                        className="menu-category-link"
                        href={`#${id}`}
                        key={category}
                        onClick={closeMenu}
                      >
                        <span aria-hidden="true">{getCategoryIcon(category)}</span>
                        <span>{category}</span>
                      </a>
                    ))}
                  </nav>
                ) : (
                  <p className="menu-description">Las categorías estarán disponibles al publicarse el catálogo.</p>
                )}
              </section>

              <section className="menu-section" aria-labelledby="menu-promotions">
                <h3 id="menu-promotions">Promociones y medios de pago</h3>
                <p className="menu-description">
                  Lorem ipsum dolor sit amet, consectetur adipiscing elit. Praesent
                  commodo sem nec ex tincidunt, vitae placerat lorem.
                </p>
              </section>

              <section className="menu-section" aria-labelledby="menu-locations">
                <h3 id="menu-locations">Horarios y direcciones</h3>
                <p className="menu-description">
                  Horarios: lunes a sábado, Lorem ipsum dolor sit amet.
                </p>
                <p className="menu-description">
                  Dirección: Calle Lorem Ipsum 123, Ciudad Ejemplo.
                </p>
              </section>

              <a
                className="menu-instagram"
                href={businessLinks.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Visitar Instagram del negocio"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle className="instagram-dot" cx="17.5" cy="6.8" r="1" />
                </svg>
                <span>Seguinos en Instagram</span>
                <span className="menu-instagram-handle">@tu_negocio</span>
              </a>
            </div>
          </section>
        </div>
      )}

      <section className="intro" aria-labelledby="page-title">
        <div className="intro-content">
          <p className="eyebrow">Nuestro catálogo</p>
          <h1 id="page-title">Encontrá tus productos favoritos</h1>
          <p>Explorá lo que tenemos disponible hoy.</p>
        </div>
        <span className="intro-decoration" aria-hidden="true">✳</span>
      </section>

      {categoriesWithProducts.length > 0 && (
        <nav className="category-nav" aria-label="Ir a categoría">
          <div className="category-nav-inner">
            {categoriesWithProducts.map(({ category, id }) => (
              <a className="category-link" key={category} href={`#${id}`}>
                <span aria-hidden="true">{getCategoryIcon(category)}</span>
                <span>{category}</span>
              </a>
            ))}
          </div>
        </nav>
      )}

      <div className="catalog-content">
        {catalogState.status === "loading" && <LoadingState />}
        {catalogState.status === "not-published" && (
          <div className="status-panel">
            <span className="status-icon" aria-hidden="true">◇</span>
            <h2>El catálogo aún no está publicado</h2>
            <p>Volvé a visitarnos pronto para conocer los productos disponibles.</p>
          </div>
        )}
        {catalogState.status === "error" && (
          <ErrorState message={catalogState.message} onRetry={retry} />
        )}
        {catalogState.status === "ready" && categoriesWithProducts.length === 0 && (
          <div className="status-panel">
            <span className="status-icon" aria-hidden="true">♡</span>
            <h2>No hay productos disponibles</h2>
            <p>En este momento no tenemos productos vigentes para mostrar.</p>
          </div>
        )}
        {catalogState.status === "ready" && categoriesWithProducts.length > 0 && (
          <div className="category-sections">
            {categoriesWithProducts.map(({ category, products, id }) => (
              <section className="category-section" id={id} key={category}>
                <div className="section-heading">
                  <span className="section-icon" aria-hidden="true">{getCategoryIcon(category)}</span>
                  <h2>{category}</h2>
                  <span className="section-count">{products.length}</span>
                </div>
                <div className="product-grid">
                  {products.map((product) => (
                    <ProductCard key={product.codigo} product={product} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <footer className="site-footer">
        <span className="footer-mark" aria-hidden="true">C</span>
        <p>Productos para disfrutar todos los días.</p>
      </footer>
    </main>
  );
}
