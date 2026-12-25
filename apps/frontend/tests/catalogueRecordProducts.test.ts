import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getCatalogueDisplayProductCount,
  resolveCatalogueProductsPure,
  type CatalogueRecordProductsLike,
} from "../src/modules/sourcewiz/utils/catalogueRecordProducts.ts";
import type { CatalogProductItem } from "../src/modules/sourcewiz/utils/pptxExport.ts";

// Isolated fixtures mirroring VPS /api/v1/catalogue/records & /api/v1/catalogue/products shapes
const FIXTURE_RECORDS: Array<CatalogueRecordProductsLike & { id: string; catalogueName: string }> = [
  {
    id: "cat-fixture-active-1",
    catalogueName: "Fixture Active Catalogue",
    productCount: 2,
    productIds: ["prod-uuid-1", "prod-uuid-missing"],
    productSummaries: [
      { id: "prod-uuid-1", sku: "SKU-001", name: "Dining Table", category: "Tables" },
    ],
  },
  {
    id: "cat-fixture-ids-only-2",
    catalogueName: "Fixture IDs Only Catalogue",
    productCount: 2,
    productIds: ["prod-uuid-1", "prod-uuid-2"],
  },
  {
    id: "cat-fixture-draft-3",
    catalogueName: "Fixture Draft Catalogue",
    productCount: 0,
    productIds: [],
    productSummaries: [],
  },
];

const FIXTURE_PRODUCTS: CatalogProductItem[] = [
  {
    id: "prod-uuid-1",
    sku: "SKU-001",
    name: "Dining Table",
    category: "Tables",
    cbm: 0.45,
    fobPriceUsd: 120,
    moq: 10,
  },
  {
    id: "prod-uuid-2",
    sku: "SKU-002",
    name: "Accent Chair",
    category: "Chairs",
    cbm: 0.22,
    fobPriceUsd: 65,
    moq: 20,
  },
];

test("reproduces VPS bug: calling setState during render when records arrive before products triggers React Error #301", () => {
  function BuggyVpsHistoryTable() {
    const [, setToast] = React.useState("");
    const allProducts: CatalogProductItem[] = []; // /catalogue/products still pending

    // Mirrors VPS SourcewizCatalogueHistoryPage-DODUCxnm.js V(t) calling h(...) during render
    const buggyResolve = (rec: CatalogueRecordProductsLike) => {
      const resolved = (rec.productIds || []).map((id) => allProducts.find((p) => p.id === id));
      if (resolved.some((p) => !p)) {
        setToast("Some catalogue products are unavailable. Edit the catalogue before exporting.");
        return [];
      }
      return resolved;
    };

    return React.createElement(
      "div",
      null,
      FIXTURE_RECORDS.map((rec) => {
        const prods = buggyResolve(rec);
        return React.createElement("div", { key: rec.id }, `${rec.catalogueName}: ${prods.length}`);
      })
    );
  }

  assert.throws(
    () => renderToStaticMarkup(React.createElement(BuggyVpsHistoryTable)),
    /Too many re-renders/
  );
});

test("regression: response ordering (records resolved while products=[]) renders cleanly with 0 state updates", () => {
  function FixedHistoryTable({ products }: { products: CatalogProductItem[] }) {
    return React.createElement(
      "table",
      null,
      React.createElement(
        "tbody",
        null,
        FIXTURE_RECORDS.map((rec) => {
          const count = getCatalogueDisplayProductCount(rec, products);
          return React.createElement(
            "tr",
            { key: rec.id },
            React.createElement("td", null, `${rec.catalogueName} (${count})`)
          );
        })
      )
    );
  }

  // Condition 1: /catalogue/records arrived before /catalogue/products (products = [])
  const htmlPendingProducts = renderToStaticMarkup(
    React.createElement(FixedHistoryTable, { products: [] })
  );
  assert.match(htmlPendingProducts, /Fixture Active Catalogue \(1\)|Fixture Active Catalogue \(2\)/);
  assert.match(htmlPendingProducts, /Fixture IDs Only Catalogue \(2\)/);
  assert.match(htmlPendingProducts, /Fixture Draft Catalogue \(0\)/);

  // Condition 2: /catalogue/products resolved, still with one missing product ID in record 1
  const htmlLoadedProducts = renderToStaticMarkup(
    React.createElement(FixedHistoryTable, { products: FIXTURE_PRODUCTS })
  );
  assert.match(htmlLoadedProducts, /Fixture Active Catalogue \(1\)/);
  assert.match(htmlLoadedProducts, /Fixture IDs Only Catalogue \(2\)/);
  assert.match(htmlLoadedProducts, /Fixture Draft Catalogue \(0\)/);
});

test("regression: resolveCatalogueProductsPure reports missingProductIds without side effects", () => {
  // Missing product ID when products list is empty (response ordering race)
  const pendingRes = resolveCatalogueProductsPure(FIXTURE_RECORDS[1], []);
  assert.deepEqual(pendingRes.products, []);
  assert.deepEqual(pendingRes.missingProductIds, ["prod-uuid-1", "prod-uuid-2"]);
  assert.equal(pendingRes.displayCount, 2);

  // Partial missing product ID after products list loads
  const partialRes = resolveCatalogueProductsPure(FIXTURE_RECORDS[0], FIXTURE_PRODUCTS);
  assert.equal(partialRes.products.length, 1);
  assert.equal(partialRes.products[0].id, "prod-uuid-1");
  assert.deepEqual(partialRes.missingProductIds, ["prod-uuid-missing"]);

  // Complete match
  const fullRes = resolveCatalogueProductsPure(FIXTURE_RECORDS[1], FIXTURE_PRODUCTS);
  assert.equal(fullRes.products.length, 2);
  assert.deepEqual(fullRes.missingProductIds, []);
  assert.equal(fullRes.displayCount, 2);
});

test("missing products never manufacture SKU, MOQ, price or category from summaries", () => {
 const result = resolveCatalogueProductsPure(FIXTURE_RECORDS[0], []);
 assert.deepEqual(result.products, []);
 assert.equal(result.displayCount, 2);
});
