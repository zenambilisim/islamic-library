# Hikme arama akışı

Bu not, Hikme sohbetinin **bugünkü** arama davranışını anlatır. Aralık 2026’da koddan çıkarılmıştır (`src/lib/chat-rag.ts`, `scripts/index-books.mjs`). Amaç, aramayı değiştirmeden önce hangi RPC’nin çalıştığını, embedding’in nasıl üretildiğini ve kitap/sayfa atfının nereden geldiğini sabitlemektir.

Kurulum adımları için projedeki `docs/HIKME-CHAT-SETUP.md` dosyasına bakın. Bu not kurulumu tekrar etmez.

## Bu klasör

`docs/hikme-arama` tek başına gönderilebilir. Aşağıdaki yollar, repodaki dosyaların bu klasöre alınmış kopyalarıdır. Uygulamanın çalışan kopyası repo kökünde durur. Buradaki kopyalar aramayı değiştirmez.

| Kopya | Repodaki asıl dosya |
|-------|---------------------|
| `src/lib/chat-rag.ts` | aynı yol |
| `src/app/api/chat/route.ts` | aynı yol |
| `src/app/api/admin/chat-settings/test/route.ts` | aynı yol |
| `src/views/Admin/ChatSettingsPage.tsx` | aynı yol |
| `scripts/index-books.mjs` | aynı yol |
| `scripts/build-vector-index-batches.mjs` | aynı yol |
| `docs/rag-setup-match-fix.sql` | aynı yol |

## Kısa sonuç

- Canlı vektör araması, 238 index batch hazırken `match_book_chunks_slice` ve `match_book_chunks_batch` üzerinden gider.
- `match_book_chunks` yalnızca batch araması boş dönerse veya zaman aşımına düşerse çalışır.
- `match_book_chunks_global` kodda yoktur.
- Kitap parçaları ve kullanıcı sorusu aynı modelle embed edilir: `text-embedding-3-small` (`vector(1536)`).
- Soru, embedding’den önce yeniden yazılmaz. Kırpılmış metin olduğu gibi gönderilir.
- Kitap adı veya yazar adı eşleşirse arama o kitaplarda kalır; kütüphanenin geri kalanına bakılmaz.
- Kitap açıklaması ön filtre değildir. Eşleşen kitabın açıklaması, sabit skorla sahte bir parça olarak listenin başına eklenir.
- GPT’ye giden kitap adı ve sayfa veritabanından okunur. Cevap cümlesindeki atfı model bu metinden üretir.

## Akış

```mermaid
flowchart TD
  Q[Kullanıcı sorusu] --> T[Kırp: trim ve en fazla 2000 karakter]
  T --> E["Embedding: text-embedding-3-small"]
  T --> C[Katalog ifadeleri: kitap adı ve yazar]
  C --> Hit{Ad veya yazar eşleşti ve parça bulundu mu?}
  Hit -->|Evet| Cat["match_book_chunks_batch yalnızca bu kitaplar"]
  Cat --> Stop[Arama biter]
  Hit -->|Hayır| Ready{Hazır index batch var mı?}
  Ready -->|Evet| Batch{Batch satırında slice_filters var mı?}
  Batch -->|Evet| Slice[match_book_chunks_slice]
  Batch -->|Hayır| BBatch[match_book_chunks_batch]
  Slice --> Found{Parça döndü mü?}
  BBatch --> Found
  Found -->|Evet| Use[Bu parçalar kullanılır]
  Found -->|Hayır| Legacy[match_book_chunks]
  Ready -->|Hayır| Legacy
  Legacy --> Timeout{Zaman aşımı?}
  Timeout -->|Evet| Legacy2["match_book_chunks, dil filtresi yok"]
  Timeout -->|Hayır| Use
  Legacy2 --> Use
  Use --> Prompt[Kaynak metni + soru GPT'ye gider]
```

Karar `searchChunks` içindedir. Ziyaretçi sohbeti `POST /api/chat`, admin testi `POST /api/admin/chat-settings/test` aynı fonksiyonu çağırır.

## 1. RPC fonksiyonları

| Fonksiyon | Ne zaman |
|-----------|----------|
| `match_book_chunks_batch` | Katalog bir kitap seçtiyse, yalnızca o kitapların kimlikleriyle. Batch satırında `slice_filters` yoksa, o grubun kitaplarıyla. |
| `match_book_chunks_slice` | Batch satırında `slice_filters` varsa. Büyük kitaplar kimlik aralığına bölündüğünde bu yol kullanılır. |
| `match_book_chunks` | Hazır batch yoksa, ya da batch araması boş/zaman aşımı verirse. İkinci denemede `filter_language` boş gönderilir. |
| `match_book_chunks_global` | Repoda yok. |

Batch planı `scripts/build-vector-index-batches.mjs` ile yazılır. Chunk sayısı grup sınırını aşan kitap dilimlenir ve `chunk_index_batches.slice_filters` dolar. Diğer gruplar birden fazla kitabın `book_ids` listesidir.

Hazır batch varken bile grupların tamamı aranmaz:

| Sınır | Değer | Anlamı |
|-------|-------|--------|
| `MAX_BATCH_TASKS` | 24 | Katalog önceliği yoksa `batch_no` sırasıyla en fazla 24 görev. |
| Katalog önceliği | eşleşen görevler + kalan slot | Adı geçen kitabın görevleri öne alınır, liste yine 24 ile sınırlıdır. |
| `BATCH_SEARCH_CONCURRENCY` | 8 | Aynı anda çalışan görev sayısı. |
| `PER_BATCH_TIMEOUT_MS` | 4000 | Tek görev. Süre dolunca o görev boş sayılır. |
| `TOTAL_SEARCH_BUDGET_MS` | 10000 | Toplam süre. Dolunca eldeki parçalarla durulur. |
| `EARLY_EXIT_THRESHOLD` | 0.48 | Yeterli parça varsa ve en yüksek skor bu eşiğin üstündeyse, görevlerin yaklaşık dörtte birinden sonra arama kesilir. |

238 batch’in tamamının hazır olması, her soruda 238 grubun da tarandığı anlamına gelmez.

## 2. Embedding modeli

| Ne | Model | Nerede |
|----|-------|--------|
| Kitap parçaları | `text-embedding-3-small` | `scripts/index-books.mjs` |
| Kullanıcı sorusu | `text-embedding-3-small` | `src/lib/chat-rag.ts` içindeki `embedQuery` |

Sütun tipi `vector(1536)`. Veritabanında model adı tutulmaz. Kayıtlı vektörler, bu index script’inin yazdığı vektörlerdir.

Parça üretimi:

- PDF sayfa metni veya DOCX gövdesi alınır.
- Null bayt ve bozuk karakterler temizlenir, boşluklar tek boşluğa indirilir.
- 1500 karakterlik parçalar, 200 karakter örtüşmeyle yazılır.
- Sayfa numarası PDF sayfa numarasından gelir. DOCX için sayfa `1` yazılır.
- Embedding, bu parça metninin kendisidir. Anlamlı bir özet veya soru-cevap çiftine çevrilmez.

## 3. Kullanıcı sorusu embedding’den önce

Embedding’e giden metin sorunun kendisidir:

1. Baş ve sondaki boşluklar alınır.
2. 2000 karakterde kesilir.
3. Bu metin `text-embedding-3-small` modeline gider.

Yeniden yazma, çeviri, sorgu genişletme veya stopword temizliği yoktur. Sohbet geçmişi embedding’e girmez. Geçmiş, en fazla son 8 tur olarak yalnızca GPT isteğine eklenir.

Stopword listesi başka bir iş için durur: katalog ifadesi çıkarmak ve kitap içi `ILIKE` araması. Bu işlem embedding metnini değiştirmez.

## 4. Chunk aramasından önceki filtre

İki ayrı kapı vardır.

**Katalog kapısı.** Sorudan tırnak içi ifadeler, ardından 2–5 kelimelik diziler ve 5 karakterden uzun tek kelimeler çıkarılır. En fazla 12 ifade. Bunlar `books.title` ve `authors.name` üzerinde `ILIKE` ile aranır. Önce arayüz dili, eşleşme yoksa dilsiz ikinci geçiş. Güçlü bir başlık eşleşmesi yazar eşleşmelerini eleyebilir. En fazla 8 kitap kalır.

Bu liste doluysa ve parçalar bulunursa genel arama çalışmaz. Parçalar üç yerden birleşir:

| Tür | Nasıl bulunur | Yazılan benzerlik |
|-----|----------------|-------------------|
| Kitap açıklaması | `books.description`. Bu bir chunk değildir. | 0.99 |
| Metin eşleşmesi | Seçilen kitapta chunk içeriği `ILIKE` | 0.95 |
| Vektör | `match_book_chunks_batch`, eşik 0.12 | Gerçek kosinüs skoru |
| İlk sayfalar | Yukarıdakiler 2 parçadan azsa, sayfa sırasıyla ilk 3 chunk | 0.85 |

0.99, 0.95 ve 0.85 pgvector skoru değildir. Sıralamada gerçek skorlarla aynı kolonda dururlar, bu yüzden açıklama parçası listenin başına yerleşir. Açıklama parçasının sayfa numarası boştur.

**Dil kapısı.** Arayüz dili `tr`, `en`, `ru` veya `az` ise batch listesi, o dilde en az bir kitabı olan gruplarla sınırlanır. RPC dil parametresi almaz. Dönen parçalardan dili uymayan kitaplar sonra elenir. Eşik, admin ayarındaki `similarityThreshold` değeridir. Varsayılan 0.35. Katalog kısayolu bu eşiği kullanmaz. Kendi sabit skorları ve 0.12’lik vektör eşiği geçerlidir.

Kitap açıklaması, genel aramadan önce bir filtre değildir.

## 5. GPT’ye giden format

Her parça şöyle bir bloğa çevrilir. Başlık `books.title` değeridir.

```text
[Kaynak 1] «Kitap adı» (sayfa 12)
parça metni

---

[Kaynak 2] «Kitap adı»
parça metni
```

Sayfa numarası boş, 0 veya daha küçükse `(sayfa …)` yazılmaz.

Bu bloklar kullanıcı turunun içine konur:

```text
Aşağıdaki kitap parçalarını kullan:

…kaynak blokları…

Kullanıcı sorusu:
…
```

Sistem talimatı ayrı gider: admin’deki sistem metni, üslup, uzunluk ve cevap dili. Varsayılan parça sayısı 6’dır (`chunkCount`, 3–30). Cevap modeli admin ayarındadır. Varsayılan `gpt-4o-mini`. Embedding modeli bu ayarla değişmez.

Parça bulunamazsa modele istek gitmez. Dile göre “kütüphanede cevap bulamadım” metni döner.

## 6. Kitap adı ve sayfa numarası

| Yüzey | Kaynak |
|-------|--------|
| Prompttaki «kitap adı» | `books.title` |
| Prompttaki sayfa | `book_file_chunks.page_number` |
| Cevap cümlesindeki atıf | GPT’nin bu metinden yazdığı serbest metin |
| Sohbet kartındaki kitap | Chunk’ın `book_id` değeriyle veritabanından çekilen kayıt |

Varsayılan sistem talimatı, modelden mümkün olduğunda kitap ve sayfa belirtmesini ister. Promptta sayfa yoksa model yine de bir sayfa cümlesi kurabilir. Karttaki başlık, modelin cümlesinden okunmaz.

Yanlış kitap veya sayfa üç yerden gelebilir:

- Katalog kısayolu soruyu yanlış kitaba kilitlemiştir. Açıklama parçası 0.99 ile öndedir ve sayfası yoktur.
- Batch araması 238 grubun küçük bir dilimine bakmıştır. Doğru parça taranan 24 görevin dışındadır.
- Doğru parça prompttadır, model atıfı başka kaynağa veya olmayan bir sayfaya yazmıştır.

## 7. Debug mode

Admin → Chat Settings → Test sorusu. **Debug mode** işaretlenip Test et denince aynı arama çalışır ve cevapla birlikte şunlar görünür:

- embedding modeli
- embedding’e giden soru metni
- arama yolu: `catalog`, `batch`, `legacy`, `legacy-nolang`, `empty`
- çağrılan RPC adları
- katalogda eşleşen kitaplar
- her parçanın kitap adı, sayfa numarası, benzerliği, türü ve metni
- modele giden kaynak metni

Tür etiketleri vektör skorunu sabit katalog skorundan ayırır: `vector`, `text` (0.95), `intro` (0.85), `description` (0.99). Sayfa promptta yazılmadıysa bu da belirtilir.

Debug yalnızca admin test endpoint’ine `debug: true` gidince döner. Ziyaretçi `POST /api/chat` cevabı yalnızca sohbet bloklarıdır. Debug, sıralamayı, eşiği ve RPC seçimini değiştirmez.

## İlgili kod

| Dosya | Rol |
|-------|-----|
| `src/lib/chat-rag.ts` | Embedding, katalog, batch araması, prompt |
| `src/app/api/chat/route.ts` | Ziyaretçi sohbeti |
| `src/app/api/admin/chat-settings/test/route.ts` | Admin testi ve debug |
| `src/views/Admin/ChatSettingsPage.tsx` | Test sorusu ve Debug mode |
| `scripts/index-books.mjs` | Parça ve kitap embedding’i |
| `scripts/build-vector-index-batches.mjs` | Batch ve dilim planı |
| `docs/rag-setup-match-fix.sql` | Üç RPC’nin SQL tanımı |
