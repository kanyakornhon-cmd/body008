/* ==========================================================================
   Body Scent — script.js (ใช้ร่วมกันทุกหน้า)
   - product.html : โหลดสินค้าจาก products.json + ปุ่มกรอง mood
   - order.html   : เติม item / price จาก URL ลงฟอร์ม + ส่งออเดอร์ไป Apps Script
   - admin.html   : ดึง CSV มาแสดงเป็นตาราง (parse CSV เอง)

   ID ที่ใช้ (ต้องตรงกับไฟล์ html):
   - product.html : #filter-bar, #product-list
   - order.html   : #orderForm, #customerName, #contact, #items, #total, #note
   - admin.html   : #ordersTable (ใช้ #ordersTable tbody)
   ========================================================================== */

/* --------------------------------------------------------------------------
   ตั้งค่า — แก้ 2 บรรทัดนี้เป็น URL จริงก่อนใช้งาน
   -------------------------------------------------------------------------- */
const APPS_SCRIPT_URL = "[APPS_SCRIPT_URL]";
const CSV_URL = "[CSV_URL]";

const PRODUCTS_URL = "products.json";

const MOODS = [
  { key: "all", label: "ทั้งหมด" },
  { key: "fresh", label: "Fresh" },
  { key: "sweet", label: "Sweet" },
  { key: "confident", label: "Confident" },
  { key: "romance", label: "Romance" },
];

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString("th-TH") : String(value);
}

function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/* --------------------------------------------------------------------------
   1) product.html
   -------------------------------------------------------------------------- */
let allProducts = [];

function productItemName(product) {
  // เช่น "น้ำหอมฉีดตัว Fresh เล็ก 30ml" (โรลออนไม่มีไซส์ จะใช้แค่ชื่อ)
  return product.size ? product.name + " " + product.size : product.name;
}

function buildOrderLink(product) {
  const params = new URLSearchParams({
    item: productItemName(product),
    price: String(product.price),
  });
  return "order.html?" + params.toString();
}

function createProductCard(product) {
  const card = el("article", "product-card");
  card.dataset.mood = product.mood;

  // รูป
  const imageWrap = el("div", "product-card__image");
  const img = document.createElement("img");
  img.src = product.image;
  img.alt = product.name;
  img.loading = "lazy";
  imageWrap.appendChild(img);

  // เนื้อหา
  const body = el("div", "product-card__body");

  const mood = el("div", "product-card__mood mood-label");
  mood.dataset.mood = product.mood;
  mood.appendChild(el("span", "mood-dot"));
  mood.appendChild(el("span", "", capitalize(product.mood)));

  const name = el("h3", "product-card__name", product.name);

  const meta = el(
    "p",
    "product-card__meta",
    product.size ? product.size : product.type === "rollon" ? "โรลออน" : ""
  );

  // ส่วนท้าย: ราคา + ปุ่มสั่งซื้อ
  const footer = el("div", "product-card__footer");

  const price = el("span", "price", formatPrice(product.price));
  price.appendChild(el("small", "", "บาท"));

  const orderBtn = el("a", "btn btn--small", "สั่งซื้อ");
  orderBtn.href = buildOrderLink(product);

  footer.appendChild(price);
  footer.appendChild(orderBtn);

  body.appendChild(mood);
  body.appendChild(name);
  if (meta.textContent) body.appendChild(meta);
  body.appendChild(footer);

  card.appendChild(imageWrap);
  card.appendChild(body);
  return card;
}

function renderProducts(moodKey) {
  const list = document.getElementById("product-list");
  if (!list) return;

  list.innerHTML = "";
  const filtered =
    moodKey === "all"
      ? allProducts
      : allProducts.filter((p) => p.mood === moodKey);

  if (filtered.length === 0) {
    list.appendChild(el("p", "text-center", "ไม่พบสินค้าในหมวดนี้"));
    return;
  }

  filtered.forEach((p) => list.appendChild(createProductCard(p)));
}

function setActiveFilter(moodKey) {
  const bar = document.getElementById("filter-bar");
  if (!bar) return;
  bar.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.mood === moodKey);
  });
}

function applyFilter(moodKey, updateUrl) {
  setActiveFilter(moodKey);
  renderProducts(moodKey);

  if (updateUrl && window.history && window.history.replaceState) {
    const url = new URL(window.location.href);
    if (moodKey === "all") {
      url.searchParams.delete("mood");
    } else {
      url.searchParams.set("mood", moodKey);
    }
    window.history.replaceState(null, "", url.toString());
  }
}

function buildFilterBar() {
  const bar = document.getElementById("filter-bar");
  if (!bar) return;

  bar.innerHTML = "";
  MOODS.forEach((m) => {
    const btn = el("button", "filter-btn");
    btn.type = "button";
    btn.dataset.mood = m.key;
    if (m.key !== "all") {
      btn.dataset.moodColor = m.key;
      const dot = el("span", "mood-dot");
      dot.dataset.mood = m.key;
      btn.appendChild(dot);
    }
    btn.appendChild(el("span", "", m.label));
    btn.addEventListener("click", () => applyFilter(m.key, true));
    bar.appendChild(btn);
  });
}

async function initProductPage() {
  const list = document.getElementById("product-list");
  if (!list) return;

  buildFilterBar();
  list.innerHTML = "";
  list.appendChild(el("p", "text-center", "กำลังโหลดสินค้า..."));

  try {
    const res = await fetch(PRODUCTS_URL);
    if (!res.ok) throw new Error("HTTP " + res.status);
    allProducts = await res.json();
  } catch (error) {
    console.error(error);
    list.innerHTML = "";
    list.appendChild(
      el("p", "text-center", "โหลดข้อมูลสินค้าไม่สำเร็จ กรุณารีเฟรชหน้านี้อีกครั้ง")
    );
    return;
  }

  // ?mood=xxx กรองอัตโนมัติ (ถ้าค่าไม่ถูกต้องให้แสดงทั้งหมด)
  const moodParam = (new URLSearchParams(window.location.search).get("mood") || "")
    .trim()
    .toLowerCase();
  const validMood = MOODS.some((m) => m.key === moodParam) ? moodParam : "all";
  applyFilter(validMood, false);
}

/* --------------------------------------------------------------------------
   2) order.html
   -------------------------------------------------------------------------- */
function initOrderPage() {
  const form = document.getElementById("orderForm");
  if (!form) return;

  // เติม item และ price จาก URL ลงช่อง #items และ #total ทันทีที่โหลด
  const params = new URLSearchParams(window.location.search);
  const itemParam = params.get("item");
  const priceParam = params.get("price");

  const itemsInput = document.getElementById("items");
  const totalInput = document.getElementById("total");

  if (itemsInput && itemParam) itemsInput.value = itemParam;
  if (totalInput && priceParam) totalInput.value = priceParam;

  // ส่งออเดอร์
  form.addEventListener("submit", function (event) {
    event.preventDefault();

    if (typeof form.reportValidity === "function" && !form.reportValidity()) {
      return;
    }

    const getValue = (id) => {
      const field = document.getElementById(id);
      return field ? field.value.trim() : "";
    };

    const payload = {
      customerName: getValue("customerName"),
      contact: getValue("contact"),
      items: getValue("items"),
      total: getValue("total"),
      note: getValue("note"),
    };

    const submitBtn = form.querySelector('[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    fetch(APPS_SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify(payload),
    })
      .then(() => {
        window.location.href = "thankyou.html";
      })
      .catch((error) => {
        console.error(error);
        alert("เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
        if (submitBtn) submitBtn.disabled = false;
      });
  });
}

/* --------------------------------------------------------------------------
   3) admin.html
   -------------------------------------------------------------------------- */

// parse CSV เอง: รองรับเครื่องหมายคำพูด, "" (escape), คอมมาและขึ้นบรรทัดใหม่ในช่อง
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // ตัด BOM

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  // แถวสุดท้ายที่ไม่มีขึ้นบรรทัดใหม่ปิดท้าย
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // ตัดแถวว่างทิ้ง
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function renderOrdersMessage(tbody, message) {
  tbody.innerHTML = "";
  const tr = document.createElement("tr");
  const td = el("td", "text-center", message);
  td.colSpan = 6;
  tr.appendChild(td);
  tbody.appendChild(tr);
}

async function initAdminPage() {
  const tbody = document.querySelector("#ordersTable tbody");
  if (!tbody) return;

  renderOrdersMessage(tbody, "กำลังโหลดข้อมูล...");

  let rows;
  try {
    const res = await fetch(CSV_URL, { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    rows = parseCSV(await res.text());
  } catch (error) {
    console.error(error);
    renderOrdersMessage(tbody, "โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้านี้อีกครั้ง");
    return;
  }

  // แถวแรกคือหัวตาราง — ข้ามไป แล้วกลับลำดับให้รายการล่าสุดขึ้นก่อน
  const dataRows = rows.slice(1).reverse();

  if (dataRows.length === 0) {
    renderOrdersMessage(tbody, "ยังไม่มีรายการสั่งซื้อ");
    return;
  }

  tbody.innerHTML = "";
  dataRows.forEach((r) => {
    // คอลัมน์: วันเวลา, ชื่อลูกค้า, เบอร์โทร/Line, รายการสินค้า, จำนวนเงินรวม, หมายเหตุ
    const tr = document.createElement("tr");
    for (let i = 0; i < 6; i++) {
      let value = r[i] !== undefined ? r[i] : "";
      if (i === 4 && value !== "" && Number.isFinite(Number(value))) {
        value = formatPrice(value);
      }
      tr.appendChild(el("td", "", value));
    }
    tbody.appendChild(tr);
  });
}

/* --------------------------------------------------------------------------
   Init — ทำงานเฉพาะหน้าที่มี element นั้นๆ
   -------------------------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", function () {
  initProductPage();
  initOrderPage();
  initAdminPage();
});
