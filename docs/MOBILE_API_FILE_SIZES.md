# Islamic Library — Mobil dosya boyutu API

Kitap indirme boyutlarının hangi uçlarda, hangi alanlarla geldiği.

Katalog genel rehberi: [`MOBILE_API.md`](./MOBILE_API.md).

**Base URL:** `https://<PRODUCTION_DOMAIN>`  
Örnek local: `http://localhost:3000`

Boyut kaynağı: `book_files.file_size_text` (ve `file_size_mb`). Kitap satırındaki `books.file_size` kullanılmaz.

---

## Boyut alanları (Book objesi içinde)

Boyut **ayrı bir endpoint değildir.** Kitap dönen her yanıtta Book’un parçasıdır.

| Alan | Tip | Ne zaman kullan |
|------|-----|-----------------|
| `formatSizes.pdf` | string? | PDF indirme butonu |
| `formatSizes.epub` | string? | EPUB indirme butonu |
| `formatSizes.doc` | string? | DOC/DOCX indirme butonu |
| `fileSize` | string | Kart / özet. PDF varsa o, yoksa EPUB, yoksa DOC. Kayıt yoksa `""` |
| `formats` | `{ pdf?, epub?, doc? }` | Dosya URL/path (boyut değil; indirme için) |

Değer örnekleri: `"2.8 MB"`, `"501.5 KB"`. Ham byte veya `file_size_mb` API’de **yoktur**.

```json
{
  "id": "001f8635-bfba-42df-b754-8c265ac99b20",
  "title": "İngiliz Casusunun İtirafları",
  "formats": {
    "pdf": "...",
    "epub": "...",
    "doc": "..."
  },
  "formatSizes": {
    "pdf": "501.5 KB",
    "epub": "170.8 KB",
    "doc": "297.1 KB"
  },
  "fileSize": "501.5 KB",
  "pages": 120
}
```

İndirme satırında `formats.pdf` ile `formatSizes.pdf` birlikte kullanılır. Format yoksa ilgili `formatSizes` anahtarı da olmaz.

Eski kayıtlarda `file_size_text` boşsa: `formatSizes` `{}`, `fileSize` `""` — UI’da gizleyin.

---

## Size gelen uçlar

Auth gerekmez (okuma listesi hariç).

### 1. Kitap listesi

```http
GET /api/books?page=0&limit=20&language=tr&sortBy=uploadDate&withTotal=1
```

**Yanıt:** `{ books, total, hasMore }`

Her `books[]` öğesi tam Book objesidir: `id`, `slug`, `title`, `author`, `authors`, `authorIds`, `description`, `coverImage`, `category`, `categoryId`, `categorySlug`, `formats`, **`formatSizes`**, `pages`, **`fileSize`**, `downloadCount`, `language`, `createdAt`, `updatedAt`.

`ids=uuid1,uuid2` ile çağrılırsa yanıt sadece `{ books }` (aynı Book + boyut alanları).

### 2. Tek kitap

```http
GET /api/books/{id}
```

**Yanıt:** Book objesi (sarmalayıcı yok). Aynı boyut alanları.

`404` — kitap yok.

### 3. Yazara göre kitaplar

```http
GET /api/authors/by-id/{id}/books
GET /api/authors/{name}/books?language=tr
```

**Yanıt:** `{ books }` — her öğe tam Book + `formatSizes` / `fileSize`.

### 4. Okuma listesi (Bearer zorunlu)

```http
GET /api/user/reading-list
GET /api/user/reading-list?status=reading
Authorization: Bearer <access_token>
```

**Yanıt:** `{ items: [{ status, updatedAt, book }] }`

Boyut `items[].book` içindedir (`formatSizes`, `fileSize` + diğer Book alanları).

Aşağıdaki varyantlar **kitap (dolayısıyla boyut) dönmez:**

| İstek | Yanıt | Size? |
|-------|--------|-------|
| `?bookIds=id1,id2` | `{ statuses }` | hayır |
| `?bookId=<uuid>` | `{ bookId, status }` | hayır |

---

## Size gelmeyen uçlar

| Uç | Neden |
|----|--------|
| `GET /api/categories` | Sadece kategori |
| `GET /api/authors`, `GET /api/authors/by-id/{id}` | Sadece yazar |
| `GET /api/user/session` | Profil |
| `POST /api/books/signed-url` | `{ url }` — dosya indirme adresi |
| `POST /api/download-log` | Sayaç |
| `POST /api/chat` | RAG sohbet |
| `POST /api/user/auth/*` | Auth |

Yeni kitap oluşturma (`POST /api/books`) Book döner ama dosyalar henüz yüklenmemişse `formatSizes` boş, `fileSize` `""` olur. Dosya `complete` olduktan sonra tekrar `GET /api/books/{id}` alın.

---

## Mobil kullanım

Kart:

```
text = book.fileSize   // "2.8 MB" veya gizle
```

İndirme butonu:

```
label = "PDF" + (book.formatSizes?.pdf ? " · " + book.formatSizes.pdf : "")
url   = book.formats.pdf
```

`formats` dolu, `formatSizes` boş olabilir (eski kayıt). URL yine çalışır; boyutu göstermeyin.
