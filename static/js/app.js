let tmURL;
// const urlMale = "https://teachablemachine.withgoogle.com/models/OjV8A4hkV/"; //v1
const urlMale = "https://teachablemachine.withgoogle.com/models/9yhf9-8B7/"; //v2
// const urlFemale = "https://teachablemachine.withgoogle.com/models/VXq81IU-K/"; //v1
const urlFemale = "https://teachablemachine.withgoogle.com/models/Fq3_K1cua/"; //v2
let model, webcam, labelContainer, maxPredictions;
let langType = "";
let langYn = "";
var baseUrlMeta = document.querySelector('meta[name="kpopface-base-url"]');
var kpopfaceBaseUrl = baseUrlMeta ? baseUrlMeta.content.replace(/\/+$/, '') : '/kpopface';
var siteOrigin = window.location.origin || (window.location.protocol + '//' + window.location.host);
let loc = siteOrigin + kpopfaceBaseUrl + "/";
let shareAssetBase = siteOrigin + kpopfaceBaseUrl;
var deferredPrompt;

// T1.2: 결과 이미지 저장/공유를 위한 전역 변수
var currentAgency = "";        // 현재 결과 소속사 코드 (sm, jyp, yg)
var currentResultTitle = "";   // 결과 제목 (예: "SM얼굴상")
var currentResultExplain = ""; // 해시태그 설명
var currentResultCeleb = "";   // 대표 연예인
var currentPredictions = [];   // T1.10: AI 예측 결과 배열 (퍼센트 바 차트용)

/**
 * 로컬에서는 AdSense가 실제 광고를 채우지 않으므로, 같은 슬롯에만 테스트용
 * 예약 영역을 표시한다. 운영 도메인에서는 이 분기가 실행되지 않는다.
 */
function isLocalAdTestEnvironment() {
  var host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
}

function reserveLocalAdSlot(container, placement) {
  if (!isLocalAdTestEnvironment() || !container) return false;
  if (container.querySelector('[data-local-adsense-placeholder]')) return true;

  container.classList.add('adsense-dev-slot');

  var placeholder = document.createElement('div');
  var title = document.createElement('strong');
  var description = document.createElement('span');

  placeholder.className = 'adsense-dev-placeholder';
  placeholder.setAttribute('data-local-adsense-placeholder', 'true');
  placeholder.setAttribute('role', 'status');
  placeholder.setAttribute('aria-label', 'Google AdSense local test slot');
  title.textContent = 'Google AdSense 테스트 영역';
  description.textContent = placement + ' · 로컬 개발 서버 전용';

  placeholder.appendChild(title);
  placeholder.appendChild(description);
  container.appendChild(placeholder);
  return true;
}

var INLINE_AD_RETRY_DELAY_MS = 250;
var INLINE_AD_MAX_RETRIES = 8;

function getInlineAdAvailableWidth(container, ad) {
  var containerWidth = Math.floor(container.getBoundingClientRect().width || 0);
  var adWidth = Math.floor(ad.getBoundingClientRect().width || 0);
  return Math.min(containerWidth, adWidth);
}

function retryInlineAdInitialization(container, ad, placement, attempt) {
  if (attempt >= INLINE_AD_MAX_RETRIES) {
    console.warn('Inline ad slot did not receive a usable width:', placement);
    return;
  }

  ad.dataset.adsenseRetryCount = String(attempt + 1);
  window.setTimeout(function() {
    scheduleInlineAdInitialization(container, ad, placement, attempt + 1);
  }, INLINE_AD_RETRY_DELAY_MS);
}

function scheduleInlineAdInitialization(container, ad, placement, attempt) {
  if (ad.dataset.adsenseInitialized === 'true' || ad.dataset.adsensePending === 'true') return;

  ad.dataset.adsensePending = 'true';

  // 댓글 목록이 비동기로 만들어진 직후에는 AdSense가 너비를 0으로 읽을 수 있다.
  // 두 프레임 뒤 실제 레이아웃 폭을 확인하고, 실패한 경우에만 제한적으로 재시도한다.
  requestAnimationFrame(function() {
    requestAnimationFrame(function() {
      delete ad.dataset.adsensePending;

      if (ad.dataset.adsenseInitialized === 'true') return;

      if (getInlineAdAvailableWidth(container, ad) <= 0) {
        retryInlineAdInitialization(container, ad, placement, attempt);
        return;
      }

      try {
        (adsbygoogle = window.adsbygoogle || []).push({});
        ad.dataset.adsenseInitialized = 'true';
        delete ad.dataset.adsenseRetryCount;
      } catch (error) {
        if (/No slot size/.test(String(error))) {
          retryInlineAdInitialization(container, ad, placement, attempt);
          return;
        }

        console.warn('Inline ad load error:', error);
      }
    });
  });
}

function initializeInlineAdSlots() {
  document.querySelectorAll('.ad-inline-slot').forEach(function(container) {
    var ad = container.querySelector('.adsbygoogle');
    if (!ad) return;

    var placement = container.getAttribute('data-ad-placement') || '인라인 광고 슬롯';
    if (reserveLocalAdSlot(container, placement)) return;

    scheduleInlineAdInitialization(container, ad, placement, 0);
  });
}

function reserveLocalAnalysisResultAdSlots() {
  if (!isLocalAdTestEnvironment()) return;
  document.querySelectorAll('#ad-loading-slot, .result-ad-slot').forEach(function(container) {
    reserveLocalAdSlot(container, container.getAttribute('data-ad-placement'));
  });
}

/**
 * 로딩과 결과 광고를 원래 위치에 각각 유지한다.
 * 숨겨진 화면의 ins를 다른 광고 요청이 먼저 처리하지 않도록 표시 시점에
 * 생성하고, 실제 레이아웃 폭을 확인한 뒤 각 요소를 한 번만 초기화한다.
 */
function initializeAnalysisResultAd(container) {
  if (!container) return;

  var placement = container.getAttribute('data-ad-placement');
  if (reserveLocalAdSlot(container, placement)) return;

  var ad = container.querySelector('.adsbygoogle');
  if (!ad) {
    ad = document.createElement('ins');
    ad.className = 'adsbygoogle';
    ad.style.display = 'block';
    ad.style.width = '100%';
    ad.setAttribute('data-ad-client', 'ca-pub-8955182453510440');
    ad.setAttribute('data-ad-slot', container.getAttribute('data-ad-slot'));
    ad.setAttribute('data-ad-format', 'auto');
    ad.setAttribute('data-full-width-responsive', 'true');
    container.appendChild(ad);
  }

  scheduleInlineAdInitialization(container, ad, placement, 0);
}

/**
 * 동적 AdSense 광고 로드 함수
 * 숨겨진 모달에서 광고가 로드되지 않는 문제 해결
 * @param {string} containerId - 광고를 넣을 컨테이너 ID
 * @param {string} adSlot - AdSense 슬롯 ID
 * @param {string} adFormat - 광고 포맷 (auto, rectangle 등)
 */
function fnLoadDynamicAd(containerId, adSlot, adFormat) {
  var container = document.getElementById(containerId);
  if (!container) return;

  // 모달이 완전히 렌더링된 후 광고 로드 (레이아웃 계산 대기)
  // 브라우저가 레이아웃을 계산할 시간을 주기 위해 setTimeout 사용
  setTimeout(function() {
    // 기존 광고 제거
    container.innerHTML = '';

    // 컨테이너에 명시적 width 설정 (AdSense가 크기 감지 가능하도록)
    container.style.width = '100%';

    // 새 광고 요소 생성
    var ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.style.width = '100%';
    // 광고가 채워지지 않은 경우에는 빈 100px 영역을 남기지 않는다.
    // 채워진 광고는 AdSense가 자체 높이를 적용한다.
    ins.style.minHeight = '0';
    ins.setAttribute('data-ad-client', 'ca-pub-8955182453510440');
    ins.setAttribute('data-ad-slot', adSlot);
    ins.setAttribute('data-ad-format', adFormat || 'auto');
    ins.setAttribute('data-full-width-responsive', 'true');

    container.appendChild(ins);

    if (reserveLocalAdSlot(container, '분석 중 광고 슬롯')) return;

    // 광고 로드 (추가 지연으로 레이아웃 확정 보장)
    requestAnimationFrame(function() {
      try {
        (adsbygoogle = window.adsbygoogle || []).push({});
      } catch (e) {
        console.log('Ad load error:', e);
      }
    });
  }, 300); // 300ms 지연으로 모달 transition 완료 대기
}

// T1.13: 다국어 Alert 메시지 (15개 언어 지원)
var ALERT_MESSAGES = {
  urlCopied: {
    ko: 'URL이 복사되었습니다.',
    en: 'URL copied!',
    ja: 'URLがコピーされました。',
    zh: 'URL已复制！',
    de: 'URL kopiert!',
    es: '¡URL copiada!',
    fr: 'URL copiée !',
    id: 'URL disalin!',
    nl: 'URL gekopieerd!',
    pl: 'URL skopiowany!',
    pt: 'URL copiado!',
    ru: 'URL скопирован!',
    tr: 'URL kopyalandı!',
    uk: 'URL скопійовано!',
    vi: 'Đã sao chép URL!'
  },
  completeTestFirst: {
    ko: '먼저 테스트를 완료해주세요!',
    en: 'Please complete the test first!',
    ja: 'まずテストを完了してください！',
    zh: '请先完成测试！',
    de: 'Bitte zuerst den Test abschließen!',
    es: '¡Por favor completa el test primero!',
    fr: 'Veuillez d\'abord terminer le test !',
    id: 'Silakan selesaikan tes terlebih dahulu!',
    nl: 'Voltooi eerst de test!',
    pl: 'Najpierw ukończ test!',
    pt: 'Por favor, complete o teste primeiro!',
    ru: 'Сначала завершите тест!',
    tr: 'Lütfen önce testi tamamlayın!',
    uk: 'Спочатку завершіть тест!',
    vi: 'Vui lòng hoàn thành bài test trước!'
  },
  imageFailed: {
    ko: '이미지 생성에 실패했습니다. 다시 시도해주세요.',
    en: 'Failed to create image. Please try again.',
    ja: '画像の作成に失敗しました。もう一度お試しください。',
    zh: '图片创建失败，请重试。',
    de: 'Bild konnte nicht erstellt werden. Bitte erneut versuchen.',
    es: 'Error al crear la imagen. Inténtalo de nuevo.',
    fr: 'Échec de la création de l\'image. Veuillez réessayer.',
    id: 'Gagal membuat gambar. Silakan coba lagi.',
    nl: 'Kan afbeelding niet maken. Probeer opnieuw.',
    pl: 'Nie udało się utworzyć obrazu. Spróbuj ponownie.',
    pt: 'Falha ao criar imagem. Tente novamente.',
    ru: 'Не удалось создать изображение. Попробуйте снова.',
    tr: 'Görüntü oluşturulamadı. Lütfen tekrar deneyin.',
    uk: 'Не вдалося створити зображення. Спробуйте ще раз.',
    vi: 'Tạo ảnh thất bại. Vui lòng thử lại.'
  },
  invalidImage: {
    ko: 'JPG, PNG, WebP 또는 GIF 이미지(10MB 이하)를 선택해주세요.',
    en: 'Please choose a JPG, PNG, WebP, or GIF image under 10MB.'
  },
  analysisComplete: {
    ko: '분석 완료!',
    en: 'Analysis complete!',
    ja: '分析が完了しました！',
    zh: '分析完成！',
    de: 'Analyse abgeschlossen!',
    es: '¡Análisis completado!',
    fr: 'Analyse terminée !',
    id: 'Analisis selesai!',
    nl: 'Analyse voltooid!',
    pl: 'Analiza zakończona!',
    pt: 'Análise concluída!',
    ru: 'Анализ завершён!',
    tr: 'Analiz tamamlandı!',
    uk: 'Аналіз завершено!',
    vi: 'Đã phân tích xong!'
  },
  analysisFailed: {
    ko: '분석에 실패했습니다. 사진을 다시 업로드해주세요.',
    en: 'The analysis failed. Please upload your photo again.',
    ja: '分析に失敗しました。写真をもう一度アップロードしてください。',
    zh: '分析失败，请重新上传照片。',
    de: 'Die Analyse ist fehlgeschlagen. Bitte laden Sie Ihr Foto erneut hoch.',
    es: 'El análisis falló. Vuelve a subir tu foto.',
    fr: 'L’analyse a échoué. Veuillez téléverser à nouveau votre photo.',
    id: 'Analisis gagal. Silakan unggah foto Anda lagi.',
    nl: 'De analyse is mislukt. Upload je foto opnieuw.',
    pl: 'Analiza nie powiodła się. Prześlij zdjęcie ponownie.',
    pt: 'A análise falhou. Envie sua foto novamente.',
    ru: 'Анализ не выполнен. Загрузите фотографию ещё раз.',
    tr: 'Analiz başarısız oldu. Fotoğrafınızı yeniden yükleyin.',
    uk: 'Аналіз не вдався. Завантажте фотографію ще раз.',
    vi: 'Phân tích thất bại. Vui lòng tải ảnh lên lại.'
  }
};

// T1.14: 다국어 팁/단계 텍스트
var LOADING_TEXTS = {
  tips: {
    ko: [
      "SM은 시원한 눈매와 차가운 이미지를 선호합니다",
      "JYP는 건강미와 자연스러운 매력을 중시합니다",
      "YG는 개성있고 힙한 분위기를 선호합니다",
      "SM 대표 비주얼: 카리나, 윈터, 태용",
      "JYP 대표 비주얼: 수지, 나연, 현진",
      "YG 대표 비주얼: 제니, 지수, 지드래곤"
    ],
    en: [
      "SM prefers cool eyes and a chic image",
      "JYP values healthy beauty and natural charm",
      "YG prefers unique and hip vibes",
      "SM visual icons: Karina, Winter, Taeyong",
      "JYP visual icons: Suzy, Nayeon, Hyunjin",
      "YG visual icons: Jennie, Jisoo, G-Dragon"
    ],
    ja: [
      "SMはクールな目元とシックなイメージを好みます",
      "JYPは健康美と自然な魅力を重視します",
      "YGは個性的でヒップな雰囲気を好みます",
      "SM代表ビジュアル: カリナ、ウィンター、テヨン",
      "JYP代表ビジュアル: スジ、ナヨン、ヒョンジン",
      "YG代表ビジュアル: ジェニー、ジス、G-Dragon"
    ],
    zh: [
      "SM偏好冷酷的眼神和时尚的形象",
      "JYP重视健康美和自然魅力",
      "YG偏好独特和嘻哈风格",
      "SM代表颜值: Karina, Winter, Taeyong",
      "JYP代表颜值: Suzy, Nayeon, Hyunjin",
      "YG代表颜值: Jennie, Jisoo, G-Dragon"
    ],
    de: [
      "SM bevorzugt kühle Augen und ein schickes Image",
      "JYP schätzt gesunde Schönheit und natürlichen Charme",
      "YG bevorzugt einzigartige und hippe Vibes",
      "SM Visual-Ikonen: Karina, Winter, Taeyong",
      "JYP Visual-Ikonen: Suzy, Nayeon, Hyunjin",
      "YG Visual-Ikonen: Jennie, Jisoo, G-Dragon"
    ],
    es: [
      "SM prefiere ojos fríos y una imagen sofisticada",
      "JYP valora la belleza saludable y el encanto natural",
      "YG prefiere vibras únicas y modernas",
      "Iconos visuales de SM: Karina, Winter, Taeyong",
      "Iconos visuales de JYP: Suzy, Nayeon, Hyunjin",
      "Iconos visuales de YG: Jennie, Jisoo, G-Dragon"
    ],
    fr: [
      "SM préfère les yeux froids et une image chic",
      "JYP valorise la beauté saine et le charme naturel",
      "YG préfère les vibes uniques et branchées",
      "Icônes visuelles SM: Karina, Winter, Taeyong",
      "Icônes visuelles JYP: Suzy, Nayeon, Hyunjin",
      "Icônes visuelles YG: Jennie, Jisoo, G-Dragon"
    ],
    id: [
      "SM menyukai mata dingin dan citra yang chic",
      "JYP menghargai kecantikan sehat dan pesona alami",
      "YG menyukai vibes unik dan hip",
      "Ikon visual SM: Karina, Winter, Taeyong",
      "Ikon visual JYP: Suzy, Nayeon, Hyunjin",
      "Ikon visual YG: Jennie, Jisoo, G-Dragon"
    ],
    nl: [
      "SM geeft de voorkeur aan koele ogen en een chique uitstraling",
      "JYP waardeert gezonde schoonheid en natuurlijke charme",
      "YG geeft de voorkeur aan unieke en hippe vibes",
      "SM visuele iconen: Karina, Winter, Taeyong",
      "JYP visuele iconen: Suzy, Nayeon, Hyunjin",
      "YG visuele iconen: Jennie, Jisoo, G-Dragon"
    ],
    pl: [
      "SM preferuje chłodne oczy i elegancki wizerunek",
      "JYP ceni zdrowe piękno i naturalny urok",
      "YG preferuje unikalne i modne klimaty",
      "Ikony wizualne SM: Karina, Winter, Taeyong",
      "Ikony wizualne JYP: Suzy, Nayeon, Hyunjin",
      "Ikony wizualne YG: Jennie, Jisoo, G-Dragon"
    ],
    pt: [
      "SM prefere olhos frios e uma imagem chique",
      "JYP valoriza beleza saudável e charme natural",
      "YG prefere vibrações únicas e descoladas",
      "Ícones visuais do SM: Karina, Winter, Taeyong",
      "Ícones visuais do JYP: Suzy, Nayeon, Hyunjin",
      "Ícones visuais do YG: Jennie, Jisoo, G-Dragon"
    ],
    ru: [
      "SM предпочитает холодный взгляд и шикарный образ",
      "JYP ценит здоровую красоту и естественное обаяние",
      "YG предпочитает уникальный и хипстерский стиль",
      "Визуальные иконы SM: Карина, Винтер, Тэён",
      "Визуальные иконы JYP: Сюзи, Наён, Хёнджин",
      "Визуальные иконы YG: Дженни, Джису, G-Dragon"
    ],
    tr: [
      "SM soğuk bakışları ve şık bir imajı tercih eder",
      "JYP sağlıklı güzelliğe ve doğal çekiciliğe değer verir",
      "YG benzersiz ve hip vibes'ı tercih eder",
      "SM görsel ikonları: Karina, Winter, Taeyong",
      "JYP görsel ikonları: Suzy, Nayeon, Hyunjin",
      "YG görsel ikonları: Jennie, Jisoo, G-Dragon"
    ],
    uk: [
      "SM віддає перевагу холодному погляду та шикарному образу",
      "JYP цінує здорову красу та природну чарівність",
      "YG віддає перевагу унікальним та хіповим вайбам",
      "Візуальні ікони SM: Каріна, Вінтер, Теєн",
      "Візуальні ікони JYP: Сюзі, Наєн, Хьонджін",
      "Візуальні ікони YG: Дженні, Джісу, G-Dragon"
    ],
    vi: [
      "SM thích đôi mắt lạnh lùng và hình ảnh sang trọng",
      "JYP đánh giá cao vẻ đẹp khỏe mạnh và sự quyến rũ tự nhiên",
      "YG thích phong cách độc đáo và hip",
      "Biểu tượng visual SM: Karina, Winter, Taeyong",
      "Biểu tượng visual JYP: Suzy, Nayeon, Hyunjin",
      "Biểu tượng visual YG: Jennie, Jisoo, G-Dragon"
    ]
  },
  steps: {
    ko: ["얼굴형 분석 중...", "눈, 코, 입 특징 추출 중...", "소속사별 데이터 비교 중...", "최종 매칭률 계산 중..."],
    en: ["Analyzing face shape...", "Extracting facial features...", "Comparing agency data...", "Calculating final match..."],
    ja: ["顔の形を分析中...", "顔の特徴を抽出中...", "事務所データを比較中...", "最終マッチ率を計算中..."],
    zh: ["分析脸型中...", "提取面部特征中...", "比较公司数据中...", "计算最终匹配率中..."],
    de: ["Gesichtsform analysieren...", "Gesichtszüge extrahieren...", "Agenturdaten vergleichen...", "Endgültiges Match berechnen..."],
    es: ["Analizando forma del rostro...", "Extrayendo rasgos faciales...", "Comparando datos de agencia...", "Calculando coincidencia final..."],
    fr: ["Analyse de la forme du visage...", "Extraction des traits du visage...", "Comparaison des données d'agence...", "Calcul du match final..."],
    id: ["Menganalisis bentuk wajah...", "Mengekstrak fitur wajah...", "Membandingkan data agensi...", "Menghitung kecocokan akhir..."],
    nl: ["Gezichtsvorm analyseren...", "Gezichtskenmerken extraheren...", "Bureaugegevens vergelijken...", "Definitieve match berekenen..."],
    pl: ["Analizowanie kształtu twarzy...", "Wyodrębnianie cech twarzy...", "Porównywanie danych agencji...", "Obliczanie końcowego dopasowania..."],
    pt: ["Analisando formato do rosto...", "Extraindo características faciais...", "Comparando dados da agência...", "Calculando correspondência final..."],
    ru: ["Анализ формы лица...", "Извлечение черт лица...", "Сравнение данных агентств...", "Расчёт финального совпадения..."],
    tr: ["Yüz şekli analiz ediliyor...", "Yüz özellikleri çıkarılıyor...", "Ajans verileri karşılaştırılıyor...", "Son eşleşme hesaplanıyor..."],
    uk: ["Аналіз форми обличчя...", "Вилучення рис обличчя...", "Порівняння даних агентств...", "Розрахунок фінального збігу..."],
    vi: ["Đang phân tích hình dạng khuôn mặt...", "Đang trích xuất đặc điểm khuôn mặt...", "Đang so sánh dữ liệu công ty...", "Đang tính toán kết quả cuối cùng..."]
  }
};

// 다국어 팁/단계 가져오기 함수
function getLoadingTips() {
  var lang = langType || 'ko';
  return LOADING_TEXTS.tips[lang] || LOADING_TEXTS.tips['en'];
}

function getLoadingSteps() {
  var lang = langType || 'ko';
  return LOADING_TEXTS.steps[lang] || LOADING_TEXTS.steps['en'];
}

// 다국어 메시지 가져오기 함수
function getAlertMessage(key) {
  var lang = langType || 'ko';
  if (ALERT_MESSAGES[key] && ALERT_MESSAGES[key][lang]) {
    return ALERT_MESSAGES[key][lang];
  }
  return ALERT_MESSAGES[key] ? ALERT_MESSAGES[key]['en'] : key;
}

document.addEventListener('DOMContentLoaded', function() {
  var headerIcon = document.getElementById('header__icon');
  var siteCache = document.getElementById('site-cache');
  var body = document.body;
  langType = location.pathname.split("/")[2];

  // if(!langType == "" || !langType == null || !langType == "ko") {
  //   document.getElementsByTagName("html")[0].setAttribute("lang", langType);
  //   langYn = '../';
  // } else {
  //   document.getElementsByTagName("html")[0].setAttribute("lang", "ko");
  // }

  if (typeof Kakao !== 'undefined' && typeof Kakao.init === 'function') {
    Kakao.init('8329cd81f78ef956d4487f90e5a4cd49');
  }

  if (headerIcon) {
    headerIcon.addEventListener('click', function(e) {
      e.preventDefault();
      body.classList.toggle('with--sidebar');
    });
  }

  if (siteCache) {
    siteCache.addEventListener('click', function() {
      body.classList.remove('with--sidebar');
    });
  }

  // Keep the legacy report modal dormant while the report is being prepared.
});

window.addEventListener('beforeinstallprompt', function(e) {
  console.log('beforeinstallprompt Event fired');
  e.preventDefault();

  // Stash the event so it can be triggered later.
  deferredPrompt = e;

  //class명 app-download 를 display:block 으로 변경
  document.querySelector(".app-download").style.display = "block";

  return false;
});

//header 메뉴 클릭시 페이지 이동
function fnMovePage(page) {
  if(page == "" || page == null) {
      location.href = loc;
    } else if(page == "blog") {
      location.href = "/";
    } else {
      window.open("https://mbtichat.info", "_blank");
    }
}

//언어 변경
function fnChangeLang(lang) {
  langType = lang.value;
  if(langType == "" || langType == null || langType == "ko") {
    location.href = loc;
  } else {
    location.href = loc+langType;
  }
}

// 페이지 로드 시 리그 순위 및 로컬 광고 테스트 영역 초기화
function initializePageEnhancements() {
  reserveLocalAnalysisResultAdSlots();
  initializeInlineAdSlots();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializePageEnhancements);
} else {
  initializePageEnhancements();
}

//파일 업로드
var loadingStartTime = 0;
var MIN_LOADING_DURATION = 10000; // 메인 로딩 최소 10초
var loadingInterval = null;
var loadingProgress = 0;
var activeAnalysisRunId = 0;
var analysisCompletionTimer = null;

/**
 * 현재 업로드 분석 요청이 아직 유효한지 확인한다.
 * 사용자가 빠르게 다른 사진을 선택했을 때 이전 비동기 모델 결과가
 * 새 분석 화면을 덮어쓰지 않도록 실행 번호를 비교한다.
 * @param {number} runId 분석 실행 번호
 * @returns {boolean} 현재 화면에 반영할 수 있는 실행인지 여부
 */
function isActiveAnalysisRun(runId) {
  return runId === activeAnalysisRunId;
}

/**
 * 이전 분석 완료 타이머를 제거한다.
 * 모델 분석보다 먼저 예약된 완료 콜백이 결과를 조기에 노출하는 것을 막는다.
 */
function clearAnalysisCompletionTimer() {
  if (analysisCompletionTimer) {
    clearTimeout(analysisCompletionTimer);
    analysisCompletionTimer = null;
  }
}

/**
 * 분석 시작 시 결과 전용 DOM을 비운다.
 * 결과 영역 밖으로 잘못 배치된 요소가 다시 생기더라도, 새 분석 중에는
 * 이전 점수·대표 아티스트·CTA 데이터가 화면에 남지 않도록 하는 방어층이다.
 */
function resetResultStateForAnalysis() {
  window.KpopfaceFreeResult.clear();
  $('#result-area').hide();

  var rankingList = document.getElementById('agency-ranking-list');
  if (rankingList) rankingList.innerHTML = '';

  var artistsWrap = document.getElementById('result-artists');
  var artistsList = document.getElementById('result-artists-list');
  var artistsTitle = document.getElementById('result-artists-title');
  if (artistsWrap) artistsWrap.hidden = true;
  if (artistsList) artistsList.innerHTML = '';
  if (artistsTitle) artistsTitle.textContent = '';

  var resultTitle = document.getElementById('result-title');
  var resultPercent = document.getElementById('result-percent');
  var resultExplain = document.getElementById('result-explain');
  if (resultTitle) resultTitle.textContent = '';
  if (resultPercent) resultPercent.textContent = '';
  if (resultExplain) {
    resultExplain.textContent = '';
    resultExplain.hidden = true;
  }

  currentAgency = '';
  currentResultTitle = '';
  currentResultExplain = '';
  currentResultCeleb = '';
  currentPredictions = [];
}

/**
 * 분석 진행 애니메이션을 중지한다.
 */
function stopLoadingAnimation() {
  if (loadingInterval) {
    clearInterval(loadingInterval);
    loadingInterval = null;
  }
}

/**
 * 모델 초기화 또는 예측 실패를 동일한 복구 흐름으로 처리한다.
 * @param {number} runId 실패한 분석 실행 번호
 * @param {Error} error 원본 오류
 */
function handleAnalysisFailure(runId, error) {
  if (!isActiveAnalysisRun(runId)) return;

  clearAnalysisCompletionTimer();
  stopLoadingAnimation();
  resetResultStateForAnalysis();
  $('#loading').hide();
  $('.file-upload-content').hide();
  $('.image-upload-wrap').show();
  console.error('Face analysis failed:', error);
  alert(getAlertMessage('analysisFailed'));
}

function readURL(input) {
  if (input.files && input.files[0]) {
    var file = input.files[0];
    var allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (allowedImageTypes.indexOf(file.type) === -1 || file.size > 10 * 1024 * 1024) {
      input.value = '';
      alert(getAlertMessage('invalidImage'));
      return;
    }

    var runId = ++activeAnalysisRunId;
    clearAnalysisCompletionTimer();

    var reader = new FileReader();
    reader.onload = function (e) {
      if (!isActiveAnalysisRun(runId)) return;

      // 업로드 영역 숨기고 로딩 컨텐츠 표시
      $('.image-upload-wrap').hide();
      $('.file-upload-content').show();

      // 로딩 UI에 업로드 이미지 표시
      $('#analyzing-image').attr('src', e.target.result);

      // 로딩 화면 표시, 결과 영역 숨기기
      hideRetryButtonForLoading();
      $('#loading').show();
      resetResultStateForAnalysis();

      // 팁 박스 아래의 로딩 광고를 화면 표시 후 초기화한다.
      initializeAnalysisResultAd(document.getElementById('ad-loading-slot'));

      $('.image-title').text(file.name);

      // 로딩 시작 시간 기록
      loadingStartTime = Date.now();

      // 프로그레스 애니메이션 시작
      fnStartLoadingAnimation();

      // 이미지가 로드된 후 AI 모델 초기화 및 예측
      var faceImage = document.getElementById('face-image');
      faceImage.src = e.target.result;
      faceImage.onload = function() {
        if (!isActiveAnalysisRun(runId)) return;

        init().then(function() {
          if (!isActiveAnalysisRun(runId)) return null;
          return predict();
        }).then(function() {
          if (!isActiveAnalysisRun(runId)) return;

          // 모델 예측이 끝난 뒤에만 최소 로딩 시간을 계산한다.
          var elapsed = Date.now() - loadingStartTime;
          var remaining = Math.max(0, MIN_LOADING_DURATION - elapsed);
          analysisCompletionTimer = setTimeout(function() {
            fnCompleteLoading(runId);
          }, remaining);
        }).catch(function(error) {
          handleAnalysisFailure(runId, error);
        });
      };
      faceImage.onerror = function(error) {
        handleAnalysisFailure(runId, error);
      };
    };
    reader.onerror = function(error) {
      handleAnalysisFailure(runId, error);
    };
    reader.readAsDataURL(input.files[0]);
  } else {
    removeUpload();
  }
}

// 로딩 애니메이션 시작
function fnStartLoadingAnimation() {
  stopLoadingAnimation();
  loadingProgress = 0;
  var tips = getLoadingTips();
  var steps = getLoadingSteps();

  var tipIndex = 0;
  var stepIndex = 0;

  loadingInterval = setInterval(function() {
    loadingProgress += Math.random() * 15 + 5;
    if (loadingProgress > 95) loadingProgress = 95;

    // 프로그레스 바 업데이트
    $('#progress-bar').css('width', loadingProgress + '%');
    $('#progress-text').text(Math.floor(loadingProgress) + '%');

    // 단계 텍스트 변경
    if (loadingProgress > (stepIndex + 1) * 25 && stepIndex < steps.length - 1) {
      stepIndex++;
      $('#step-text').text(steps[stepIndex]);
    }

    // 팁 변경
    if (Math.random() > 0.7) {
      tipIndex = (tipIndex + 1) % tips.length;
      $('#tip-text').text(tips[tipIndex]);
    }
  }, 300);
}

// 로딩 완료
function fnCompleteLoading(runId) {
  if (typeof runId === 'number' && !isActiveAnalysisRun(runId)) return;

  clearAnalysisCompletionTimer();
  // 프로그레스 100%로 완료
  stopLoadingAnimation();

  $('#progress-bar').css('width', '100%');
  $('#progress-text').text('100%');
  $('#step-text').text(getAlertMessage('analysisComplete'));

  // 잠시 후 결과 표시
  var completedRunId = activeAnalysisRunId;
  analysisCompletionTimer = setTimeout(function() {
    if (!isActiveAnalysisRun(completedRunId)) return;
    $('#result-area').show();
    $('#loading').hide();
    initializeAnalysisResultAd(document.querySelector('#result-area .result-ad-slot'));
    analysisCompletionTimer = null;
  }, 500);
}

//파일 삭제버튼
function removeUpload() {
  window.KpopfaceFreeResult.clear();
  //페이지 새로고침
  location.reload();
}

//공유하기 버튼클릭
function fn_sendFB(sns) {
  var thisUrl = ""
  var snsTitle = "";
  var snsDesc = "";
  var thumbUrl = "";
  langType = location.pathname.split("/")[2];
  if(!langType == "" || !langType == null || !langType == "ko") {
    thisUrl = loc+langType;
    thumbUrl = shareAssetBase + "/static/img/share/thumb-en.jpg";
    if(langType == "en") {
      // 영어 번역
      snsDesc = "What is my facial resemblance to K-POP entertainment agencies?";
    } else if(langType == "de") {
      // 독일어 번역
      snsDesc = "Wie ähnlich sieht mein Gesicht den K-POP Unterhaltungsagenturen aus?";
    } else if(langType == "es") {
      // 스페인어 번역
      snsDesc = "¿A qué agencia de entretenimiento de K-POP se parece mi rostro?";
    } else if(langType == "fr") {
      // 프랑스어 번역
      snsDesc = "À quelle agence de divertissement K-POP ressemble mon visage ?";
    } else if(langType == "id") {
      // 인도네시아어 번역
      snsDesc = "Wajah saya menyerupai agensi hiburan K-POP yang mana?";
    } else if(langType == "ja") {
      // 일본어 번역
      snsDesc = "私の顔はK-POPエンターテインメント事務所にどれくらい似ているでしょうか？";
    } else if(langType == "nl") {
      // 네덜란드어 번역
      snsDesc = "Hoe lijkt mijn gezicht op K-POP entertainmentbureaus?";
    } else if(langType == "pl") {
      // 폴란드어 번역
      snsDesc = "Jakie są podobieństwa mojej twarzy do agencji rozrywkowych K-POP?";
    } else if(langType == "pt") {
      // 포르투갈어 번역
      snsDesc = "Qual é a semelhança do meu rosto com as agências de entretenimento K-POP?";
    } else if(langType == "ru") {
      // 러시아어 번역
      snsDesc = "Какое сходство моего лица с агентствами развлечений K-POP?";
    } else if(langType == "tr") {
      // 터키어 번역
      snsDesc = "Yüzüm K-POP eğlence ajanslarına ne kadar benziyor?";
    } else if(langType == "uk") {
      // 우크라이나어 번역
      snsDesc = "До яких агентств розваг K-POP схоже моє обличчя?";
    } else if(langType == "vi") {
      // 베트남어 번역
      snsDesc = "Gương mặt của tôi giống với công ty giải trí K-POP nào?";
    } else if(langType == "zh") {
      // 중국어 번역
      snsDesc = "我的脸与K-POP娱乐公司相似吗？";
    } else {
      // 영어 번역
      snsDesc = "What is my facial resemblance to K-POP entertainment agencies?";
    }
  } else {
    thisUrl = loc;
    thumbUrl = shareAssetBase + "/static/img/share/thumb.jpg";
    snsDesc = "내 얼굴은 K-POP 엔터 소속사중 어떤 얼굴상일까?";
  }

  // Use the rendered page metadata so every locale shares the same app title.
  snsTitle = document.title.trim();
  var shareDescription = document.querySelector('meta[name="description"]');
  if (shareDescription) snsDesc = shareDescription.content;

  if( sns == 'facebook' ) {
    var url = "http://www.facebook.com/sharer/sharer.php?u="+encodeURIComponent(thisUrl);
    window.open(url, "", "width=486, height=286");
  }
  else if( sns == 'twitter' ) {
    var url = "http://twitter.com/share?url="+encodeURIComponent(thisUrl)+"&text="+encodeURIComponent(snsTitle);
    window.open(url, "tweetPop", "width=486, height=286,scrollbars=yes");
  }
  else if( sns == 'band' ) {
    var url = "http://www.band.us/plugin/share?body="+encodeURIComponent(snsTitle)+"&route="+encodeURIComponent(thisUrl);
    window.open(url, "shareBand", "width=400, height=500, resizable=yes");
  }
  else if( sns == 'kakaotalk' ) {
    // 카카오링크 버튼 생성
    Kakao.Link.sendDefault({
        objectType: 'feed',
        content: {
          title: snsTitle,                    // 제목
          description: snsDesc,               // 설명
          imageUrl: thumbUrl,  // 썸네일 이미지
          link: {
              mobileWebUrl: thisUrl,
              webUrl: thisUrl
          }
        }
    });
  } else if( sns == 'kakaostory') {
    // 사용할 앱의 JavaScript 키 설정
    Kakao.Story.share({
      url: thisUrl,
      text: snsTitle
    });
  } else if( sns == 'copyurl') {
    var tmp = document.createElement('input');
    var url = thisUrl;
    document.body.appendChild(tmp);
    tmp.value = url;
    tmp.select();
    document.execCommand("copy");
    document.body.removeChild(tmp);
    alert(getAlertMessage('urlCopied'));
  } 
}

/**
 * T1.2: 결과 이미지 저장/공유 함수
 * - 모바일: Web Share API로 공유
 * - PC: 자동 다운로드
 */
async function fnSaveResultImage() {
  // 저장 버튼 찾기 (중복 클릭 방지)
  var saveBtn = document.getElementById('save-image-btn');
  var originalText = '';
  if (saveBtn) {
    originalText = saveBtn.querySelector('.save-image-text') ? 
                   saveBtn.querySelector('.save-image-text').textContent : 
                   saveBtn.textContent;
    saveBtn.disabled = true;
    if (saveBtn.querySelector('.save-image-text')) {
      saveBtn.querySelector('.save-image-text').textContent = '생성중...';
    } else {
      saveBtn.textContent = '생성중...';
    }
  }
  
  try {
    // 결과가 있는지 확인
    if (!currentAgency || !currentResultTitle) {
      alert(getAlertMessage('completeTestFirst'));
      return;
    }
    
    // T1.9: 사용자 업로드 이미지 가져오기
    var userImage = document.getElementById('face-image');
    var userImageSrc = userImage ? userImage.src : null;
    
    // generateResultImage 함수 호출 (imageGenerator.js)
    var imageBlob = await generateResultImage({
      agency: currentAgency,
      title: currentResultTitle,
      explain: currentResultExplain,
      celeb: currentResultCeleb,
      lang: langType || 'ko',
      userImageSrc: userImageSrc,  // T1.9: 사용자 이미지 전달
      predictions: currentPredictions  // T1.10: AI 예측 결과 (퍼센트 바 차트)
    });
    
    // 파일명 생성
    var fileName = 'kpop-face-result-' + currentAgency + '.png';
    var imageFile = new File([imageBlob], fileName, { type: 'image/png' });
    
    // 모바일: Web Share API 사용
    if (navigator.canShare && navigator.canShare({ files: [imageFile] })) {
      await navigator.share({
        files: [imageFile],
        title: document.title.trim(),
        text: currentResultTitle
      });
      console.log('Image shared successfully');
    } else {
      // PC: 자동 다운로드
      var downloadUrl = URL.createObjectURL(imageBlob);
      var downloadLink = document.createElement('a');
      downloadLink.href = downloadUrl;
      downloadLink.download = fileName;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
      URL.revokeObjectURL(downloadUrl);
      console.log('Image downloaded:', fileName);
    }
    
  } catch (error) {
    console.error('결과 이미지 저장/공유 실패:', error);
    alert(getAlertMessage('imageFailed'));
  } finally {
    // 버튼 상태 복구
    if (saveBtn) {
      saveBtn.disabled = false;
      if (saveBtn.querySelector('.save-image-text')) {
        saveBtn.querySelector('.save-image-text').textContent = originalText;
      } else {
        saveBtn.textContent = originalText;
      }
    }
  }
}

//모달팝업창 닫기
function fnClose() {
  document.querySelector(".modal").style.display = "none";
}

//앱 다운로드 페이지 이동
function fnAppDownloadPage(app) {
  if (app == "android") {
    var url = "https://play.google.com/store/apps/details?id=com.mhhan01.kpopface"
    window.open(url);
  } else if (app == "a2hs") {
    if(deferredPrompt !== undefined) {
      // The user has had a postive interaction with our app and Chrome
      // has tried to prompt previously, so let's show the prompt.
      deferredPrompt.prompt();
  
      // Follow what the user has done with the prompt.
      deferredPrompt.userChoice.then(function(choiceResult) {
  
        console.log(choiceResult.outcome);
  
        if(choiceResult.outcome == 'dismissed') {
          console.log('User cancelled home screen install');
        }
        else {
          console.log('User added to home screen');
        }
  
        // We no longer need the prompt.  Clear it up.
        deferredPrompt = null;
      });
    }

  }
}
/* ******************************************************************************************
 * FUNCTION
****************************************************************************************** */
//이미지 로드
async function init() {
  if (document.getElementById("gender").checked) {
    tmURL = urlMale;
  } else {
    tmURL = urlFemale;
  }
  const modelURL = tmURL + "model.json";
  const metadataURL = tmURL + "metadata.json";
  model = await tmImage.load(modelURL, metadataURL);
  maxPredictions = model.getTotalClasses();
  labelContainer = document.getElementById("label-container");
  for (let i = 0; i < maxPredictions; i++) {
    var element = document.createElement("div")
    element.classList.add("d-flex");
    labelContainer.appendChild(element);
  }
}

/**
 * 무료 결과 화면에 전체 소속사 매칭률을 표시한다.
 * 상세 분석 모달은 AI 리포트 기능이 제공될 때까지 비활성 상태다.
 */
function renderFreeAgencyRanking(predictions) {
  var list = document.getElementById('agency-ranking-list');
  if (!list || !Array.isArray(predictions)) return;

  var agencyNames = { sm: 'SM', jyp: 'JYP', yg: 'YG' };
  list.innerHTML = predictions.filter(function(item) {
    return Boolean(agencyNames[item.agency]);
  }).map(function(item) {
    var agency = item.agency;
    var label = agencyNames[agency];
    var percent = Math.max(0, Math.min(100, Number(item.percent) || 0));
    return '<div class="agency-rank-item">' +
      '<div class="agency-rank-label">' + label + '</div>' +
      '<div class="agency-rank-bar-container" role="progressbar" aria-label="' + label + ' match rate" aria-valuenow="' + percent + '" aria-valuemin="0" aria-valuemax="100">' +
        '<div class="agency-rank-bar ' + agency + '" style="width: ' + percent + '%"></div>' +
      '</div>' +
      '<div class="agency-rank-percent">' + percent + '%</div>' +
    '</div>';
  }).join('');
}

/**
 * 최신 글로벌 멤버와 회사별 비주얼 히스토리의 상징적 인물을 함께 담은 편집 라인업이다.
 * 실제 닮은꼴·개인 전속·현재 소속 여부를 뜻하지 않으며, 화면에서는
 * 회사별 "대표 아티스트" 맥락으로만 사용한다.
 */
var REPRESENTATIVE_ARTISTS_BY_AGENCY = {
  sm: {
    male: [
      { ko: '텐', global: 'TEN', group: 'WayV' },
      { ko: '쇼타로', global: 'Shotaro', group: 'RIIZE' },
      { ko: '유우시', global: 'Yushi', group: 'NCT WISH' },
      { ko: '안톤', global: 'Anton', group: 'RIIZE' },
      { ko: '태민', global: 'Taemin', group: 'SHINee' },
      { ko: '카이', global: 'Kai', group: 'EXO' },
      { ko: '재현', global: 'Jaehyun', group: 'NCT 127' },
      { ko: '태용', global: 'Taeyong', group: 'NCT 127' },
      { ko: '김희철', global: 'Kim Hee-chul', group: 'Super Junior' },
      { ko: '최시원', global: 'Choi Si-won', group: 'Super Junior' },
      { ko: '영웅재중', global: 'Hero Jaejoong', group: 'TVXQ' },
      { ko: '민호', global: 'Minho', group: 'SHINee' }
    ],
    female: [
      { ko: '카르멘', global: 'Carmen', group: 'Hearts2Hearts' },
      { ko: '지우', global: 'Jiwoo', group: 'Hearts2Hearts' },
      { ko: '이안', global: 'Ian', group: 'Hearts2Hearts' },
      { ko: '카리나', global: 'Karina', group: 'aespa' },
      { ko: '윈터', global: 'Winter', group: 'aespa' },
      { ko: '아이린', global: 'Irene', group: 'Red Velvet' },
      { ko: '태연', global: 'Taeyeon', group: 'Girls’ Generation' },
      { ko: '윤아', global: 'Yoona', group: 'Girls’ Generation' },
      { ko: '서현진', global: 'Seo Hyun-jin', group: 'Actress' },
      { ko: '이연희', global: 'Lee Yeon-hee', group: 'Actress' },
      { ko: '설리', global: 'Sulli', group: 'f(x)' }
    ]
  },
  jyp: {
    male: [
      { ko: '방찬', global: 'Bang Chan', group: 'Stray Kids' },
      { ko: '필릭스', global: 'Felix', group: 'Stray Kids' },
      { ko: '토모야', global: 'Tomoya', group: 'NEXZ' },
      { ko: '유키', global: 'Yuki', group: 'NEXZ' },
      { ko: '준호', global: 'Junho', group: '2PM' },
      { ko: '택연', global: 'Taecyeon', group: '2PM' },
      { ko: '진영', global: 'Jinyoung', group: 'GOT7' },
      { ko: '현진', global: 'Hyunjin', group: 'Stray Kids' },
      { ko: '비', global: 'Rain', group: 'Solo' },
      { ko: '우영', global: 'Wooyoung', group: '2PM' },
      { ko: '정진운', global: 'Jung Jinwoon', group: '2AM' },
      { ko: '영재', global: 'Youngjae', group: 'GOT7' },
      { ko: '도운', global: 'Dowoon', group: 'DAY6' }
    ],
    female: [
      { ko: '사나', global: 'Sana', group: 'TWICE' },
      { ko: '쯔위', global: 'Tzuyu', group: 'TWICE' },
      { ko: '릴리', global: 'Lily', group: 'NMIXX' },
      { ko: '니나', global: 'Nina', group: 'NiziU' },
      { ko: '수지', global: 'Suzy', group: 'miss A' },
      { ko: '나연', global: 'Nayeon', group: 'TWICE' },
      { ko: '설윤', global: 'Sullyoon', group: 'NMIXX' },
      { ko: '예지', global: 'Yeji', group: 'ITZY' },
      { ko: '안소희', global: 'Ahn So-hee', group: 'Wonder Girls' },
      { ko: '다현', global: 'Dahyun', group: 'TWICE' },
      { ko: '채령', global: 'Chaeryeong', group: 'ITZY' }
    ]
  },
  yg: {
    male: [
      { ko: '요시', global: 'Yoshi', group: 'TREASURE' },
      { ko: '아사히', global: 'Asahi', group: 'TREASURE' },
      { ko: '하루토', global: 'Haruto', group: 'TREASURE' },
      { ko: '최현석', global: 'Choi Hyunsuk', group: 'TREASURE' },
      { ko: '지드래곤', global: 'G-Dragon', group: 'BIGBANG' },
      { ko: '태양', global: 'Taeyang', group: 'BIGBANG' },
      { ko: '송민호', global: 'Mino', group: 'WINNER' },
      { ko: '강승윤', global: 'Kang Seungyoon', group: 'WINNER' },
      { ko: '대성', global: 'Daesung', group: 'BIGBANG' },
      { ko: '비아이', global: 'B.I', group: 'iKON' },
      { ko: '바비', global: 'Bobby', group: 'iKON' }
    ],
    female: [
      { ko: '리사', global: 'Lisa', group: 'BLACKPINK' },
      { ko: '아사', global: 'Asa', group: 'BABYMONSTER' },
      { ko: '치키타', global: 'Chiquita', group: 'BABYMONSTER' },
      { ko: '파리타', global: 'Pharita', group: 'BABYMONSTER' },
      { ko: '씨엘', global: 'CL', group: '2NE1' },
      { ko: '제니', global: 'Jennie', group: 'BLACKPINK' },
      { ko: '지수', global: 'Jisoo', group: 'BLACKPINK' },
      { ko: '로제', global: 'Rosé', group: 'BLACKPINK' },
      { ko: '전소미', global: 'Jeon Somi', group: 'Solo' }
    ]
  }
};

var REPRESENTATIVE_ARTIST_LABELS = {
  ko: '대표 아티스트',
  en: 'Featured artists',
  ja: '代表アーティスト',
  zh: '代表艺人',
  de: 'Ausgewählte Künstler',
  es: 'Artistas destacados',
  fr: 'Artistes phares',
  id: 'Artis unggulan',
  nl: 'Uitgelichte artiesten',
  pl: 'Wybrani artyści',
  pt: 'Artistas em destaque',
  ru: 'Главные артисты',
  tr: 'Öne çıkan sanatçılar',
  uk: 'Представники',
  vi: 'Nghệ sĩ tiêu biểu'
};

function getRepresentativeArtists(agency, gender) {
  var agencyArtists = REPRESENTATIVE_ARTISTS_BY_AGENCY[agency];
  return agencyArtists && Array.isArray(agencyArtists[gender]) ? agencyArtists[gender] : [];
}

function getRepresentativeArtistName(artist) {
  return langType === '' || langType === 'ko' ? artist.ko : artist.global;
}

/**
 * 무료 결과의 점수와 전체 소속사 매칭률 사이에 대표 아티스트를 표시한다.
 */
function renderRepresentativeArtists(agency, gender) {
  var artists = getRepresentativeArtists(agency, gender);
  var wrap = document.getElementById('result-artists');
  var title = document.getElementById('result-artists-title');
  var list = document.getElementById('result-artists-list');

  if (!wrap || !title || !list) return artists;

  while (list.firstChild) {
    list.removeChild(list.firstChild);
  }

  if (!artists.length) {
    wrap.hidden = true;
    return artists;
  }

  var agencyNames = { sm: 'SM', jyp: 'JYP', yg: 'YG' };
  var agencyName = agencyNames[agency] || String(agency || '').toUpperCase();
  var resultLanguage = langType || 'ko';
  var label = REPRESENTATIVE_ARTIST_LABELS[resultLanguage] || REPRESENTATIVE_ARTIST_LABELS.en;
  title.textContent = agencyName + ' · ' + label;

  artists.forEach(function(artist) {
    var item = document.createElement('li');
    var name = document.createElement('span');
    var group = document.createElement('span');

    item.className = 'result-artist-chip';
    name.className = 'result-artist-name';
    group.className = 'result-artist-group';
    name.textContent = getRepresentativeArtistName(artist);
    group.textContent = artist.group;

    item.appendChild(name);
    item.appendChild(group);
    list.appendChild(item);
  });

  wrap.hidden = false;
  return artists;
}

/**
 * 결과를 다시 시도하는 행동을 무료 매칭률·리포트 CTA 아래에 둔다.
 * 모든 로케일이 기존 버튼 마크업을 유지하면서도 같은 위치를 사용한다.
 */
function moveRetryButtonBelowReportCta() {
  var retryButton = document.querySelector('.try-again-btn');
  var reportCta = document.getElementById('detail-cta-wrap');
  var retryWrap = retryButton ? retryButton.closest('.image-title-wrap') : null;

  if (!retryWrap || !reportCta) return;
  reportCta.insertAdjacentElement('afterend', retryWrap);
  retryWrap.style.display = '';
}

/**
 * 분석 중에는 재시도 버튼을 숨긴다.
 * 결과가 완성되면 moveRetryButtonBelowReportCta가 CTA 아래에 다시 표시한다.
 */
function hideRetryButtonForLoading() {
  var retryButton = document.querySelector('.try-again-btn');
  var retryWrap = retryButton ? retryButton.closest('.image-title-wrap') : null;

  if (!retryWrap) return;
  retryWrap.style.display = 'none';
}

//이미지 로드 결과
async function predict() {
  var image = document.getElementById("face-image")
  var prediction = await model.predict(image, false);
  prediction = prediction.filter(function (item) {
    return item && ['sm', 'jyp', 'yg'].indexOf(item.className) !== -1 &&
      Number.isFinite(Number(item.probability));
  }).map(function (item) {
    return {
      className: item.className,
      probability: Math.max(0, Math.min(1, Number(item.probability)))
    };
  });
  if (!prediction.length) throw new Error('No supported agency prediction returned');
  prediction.sort((a, b) => parseFloat(b.probability) - parseFloat(a.probability))
  console.log(prediction[0].className);
  var resultTitle, resultExplain, resultCeleb;
  langType = location.pathname.split("/")[2];
  if (document.getElementById("gender").checked) {
    switch (prediction[0].className) {
      case "sm":
        if(!langType == "" || !langType == null || !langType == "ko") {
          if(langType == "en") {
            // 영어 번역
            resultTitle = "SM Face Type";
            resultExplain = "#Flower Boy, #Deep Double Eyelids, #Classic Handsome";
            resultCeleb = "Celebrities from SM Entertainment: Super Junior's Kim Hee-chul, Super Junior's Choi Si-won, TVXQ's Hero Jaejoong, SHINee's Taemin, SHINee's Minho, EXO's Kai, NCT's Taeyong";
          } else if(langType == "de") {
            // 독일어 번역
            resultTitle = "SM Gesichtstyp";
            resultExplain = "#Blumenjunge, #Tiefe Doppelte Augenlider, #Klassisch Hübsch";
            resultCeleb = "Berühmtheiten von SM Entertainment: Super Junior's Kim Hee-chul, Super Junior's Choi Si-won, TVXQ's Hero Jaejoong, SHINee's Taemin, SHINee's Minho, EXO's Kai, NCT's Taeyong";
          } else if(langType == "es") {
            // 스페인어 번역
            resultTitle = "Tipo de Rostro de SM";
            resultExplain = "#Chico de Flores, #Párpados Dobles Profundos, #Galan Clásico";
            resultCeleb = "Celebridades de SM Entertainment: Kim Hee-chul de Super Junior, Choi Si-won de Super Junior, Hero Jaejoong de TVXQ, Taemin de SHINee, Minho de SHINee, Kai de EXO, Taeyong de NCT";
          } else if(langType == "fr") {
            // 프랑스어 번역
            resultTitle = "Type de Visage SM";
            resultExplain = "#Beau Garçon, #Paupières Doubles Profondes, #Beau Classique";
            resultCeleb = "Célébrités de SM Entertainment: Kim Hee-chul de Super Junior, Choi Si-won de Super Junior, Hero Jaejoong de TVXQ, Taemin de SHINee, Minho de SHINee, Kai de EXO, Taeyong de NCT";
          } else if(langType == "id") {
            // 인도네시아어 번역
            resultTitle = "Tipe Wajah SM";
            resultExplain = "#Flower Boy, #Lipatan Mata Ganda Dalam, #Ganteng Klasik";
            resultCeleb = "Selebriti dari SM Entertainment: Kim Hee-chul dari Super Junior, Choi Si-won dari Super Junior, Hero Jaejoong dari TVXQ, Taemin dari SHINee, Minho dari SHINee, Kai dari EXO, Taeyong dari NCT";
          } else if(langType == "ja") {
            // 일본어 번역
            resultTitle = "SMの顔タイプ";
            resultExplain = "#フラワーボーイ、#深い二重瞼、#クラシックハンサム";
            resultCeleb = "SMエンターテインメントの有名人：スーパージュニアのキム・ヒチョル、スーパージュニアのチェ・シウォン、東方神起のヒーロー・ジェジュン、SHINeeのテミン、SHINeeのミンホ、EXOのカイ、NCTのテヨン";
          } else if(langType == "nl") {
            // 네덜란드어 번역
            resultTitle = "SM Gezichtstype";
            resultExplain = "#Bloemenjongen, #Diepe Dubbele Oogleden, #Klassiek Knap";
            resultCeleb = "Beroemdheden van SM Entertainment: Kim Hee-chul van Super Junior, Choi Si-won van Super Junior, Hero Jaejoong van TVXQ, Taemin van SHINee, Minho van SHINee, Kai van EXO, Taeyong van NCT";
          } else if(langType == "pl") {
            // 폴란드어 번역
            resultTitle = "Typ Twarzy SM";
            resultExplain = "#Chłopak Kwiatowy, #Głębokie Podwójne Powieki, #Klasyczny Przystojny";
            resultCeleb = "Celebryci z SM Entertainment: Kim Hee-chul z Super Junior, Choi Si-won z Super Junior, Hero Jaejoong z TVXQ, Taemin z SHINee, Minho z SHINee, Kai z EXO, Taeyong z NCT";
          } else if(langType == "pt") {
            // 포르투갈어 번역
            resultTitle = "Tipo de Rosto SM";
            resultExplain = "#Rapaz Flor, #Pálpebras Duplas Profundas, #Bonito Clássico";
            resultCeleb = "Celebridades da SM Entertainment: Kim Hee-chul do Super Junior, Choi Si-won do Super Junior, Hero Jaejoong do TVXQ, Taemin do SHINee, Minho do SHINee, Kai do EXO, Taeyong do NCT";
          } else if(langType == "ru") {
            // 러시아어 번역
            resultTitle = "Тип лица SM";
            resultExplain = "#Цветочный парень, #Глубокие двойные веки, #Классическая красота";
            resultCeleb = "Знаменитости из SM Entertainment: Ким Хи-чоль из Super Junior, Чхве Сы-вон из Super Junior, Хиро Джеджун из TVXQ, Тэмин из SHINee, Минхо из SHINee, Кай из EXO, Тэён из NCT";
          } else if(langType == "tr") {
            // 터키어 번역
            resultTitle = "SM Yüz Tipi";
            resultExplain = "#Çiçek Çocuk, #Derin Çift Göz Kapağı, #Klasik Yakışıklı";
            resultCeleb = "SM Eğlence Ünlüleri: Super Junior'dan Kim Hee-chul, Super Junior'dan Choi Si-won, TVXQ'dan Hero Jaejoong, SHINee'den Taemin, SHINee'den Minho, EXO'dan Kai, NCT'den Taeyong";
          } else if(langType == "uk") {
            // 우크라이나어 번역
            resultTitle = "Тип обличчя SM";
            resultExplain = "#Квітковий Хлопець, #Глибокий Подвійний Перетинка, #Класично Гарний";
            resultCeleb = "Знаменитості від SM Entertainment: Кім Хі-чоль з Super Junior, Чхве Сі-вон з Super Junior, Герой Джеджун з TVXQ, Темін з SHINee, Мінхо з SHINee, Кай з EXO, Тейон з NCT";
          } else if(langType == "vi") {
            // 베트남어 번역
            resultTitle = "Kiểu Mặt của SM";
            resultExplain = "#Hoàng Tử Hoa, #Mí Mắt kép Sâu, #Đẹp Trai Cổ điển";
            resultCeleb = "Các nghệ sĩ nổi tiếng thuộc công ty giải trí SM: Kim Hee-chul của Super Junior, Choi Si-won của Super Junior, Hero Jaejoong của TVXQ, Taemin của SHINee, Minho của SHINee, Kai của EXO, Taeyong của NCT";
          } else if(langType == "zh") {
            // 중국어 번역
            resultTitle = "SM脸型";
            resultExplain = "#花美男, #深双眼皮, #经典帅气";
            resultCeleb = "SM娱乐公司的名人：Super Junior的金希澈，Super Junior的崔始源，TVXQ的张艺兴，SHINee的李泰民，SHINee的崔珉豪，EXO的金钟大，NCT的李泰容";
          } else {
            // 영어 번역
            resultTitle = "SM Face Type";
            resultExplain = "#Flower Boy, #Deep Double Eyelids, #Classic Handsome";
            resultCeleb = "Celebrities from SM Entertainment: Super Junior's Kim Hee-chul, Super Junior's Choi Si-won, TVXQ's Hero Jaejoong, SHINee's Taemin, SHINee's Minho, EXO's Kai, NCT's Taeyong";
          }
        } else {
          resultTitle = "SM얼굴상";
          resultExplain = "#꽃미남, #짙은 쌍커풀, #정석 미남";
          resultCeleb = "SM출신 연예인: 슈퍼주니어 김희철, 슈퍼주니어 최시원, 동방신기 영웅재중, 샤이니 태민, 샤이니 민호, 엑소 카이, NCT 태용";
        }
        break;
      case "jyp":
        if(!langType == "" || !langType == null || !langType == "ko") {
          if(langType == "en") {
            // 영어 번역
            resultTitle = "JYP Face Type";
            resultExplain = "#Monolids, #Charming Visuals, #Gentle Impression";
            resultCeleb = "Celebrities from JYP Entertainment: Rain, 2PM's Lee Junho, 2PM's Wooyoung, 2AM's Jung Jinwoon, GOT7's Youngjae, DAY6's Dowoon";
          } else if(langType == "de") {
            // 독일어 번역
            resultTitle = "JYP Gesichtstyp";
            resultExplain = "#Monolids, #Charmante Optik, #Sanfter Eindruck";
            resultCeleb = "Berühmtheiten von JYP Entertainment: Rain, Lee Junho von 2PM, Wooyoung von 2PM, Jung Jinwoon von 2AM, Youngjae von GOT7, Dowoon von DAY6";
          } else if(langType == "es") {
            // 스페인어 번역
            resultTitle = "Tipo de Rostro de JYP";
            resultExplain = "#Monolidos, #Atractivo Visual, #Impresión Gentil";
            resultCeleb = "Celebridades de JYP Entertainment: Rain, Lee Junho de 2PM, Wooyoung de 2PM, Jung Jinwoon de 2AM, Youngjae de GOT7, Dowoon de DAY6";
          } else if(langType == "fr") {
            // 프랑스어 번역
            resultTitle = "Type de Visage de JYP";
            resultExplain = "#Monolids, #Visuels Charmants, #Impression Douce";
            resultCeleb = "Célébrités de JYP Entertainment: Rain, Lee Junho de 2PM, Wooyoung de 2PM, Jung Jinwoon de 2AM, Youngjae de GOT7, Dowoon de DAY6";
          } else if(langType == "id") {
            // 인도네시아어 번역
            resultTitle = "Tipe Wajah JYP";
            resultExplain = "#Kelopak Mata Tunggal, #Visual Menawan, #Kesan Lembut";
            resultCeleb = "Selebriti dari JYP Entertainment: Rain, Lee Junho dari 2PM, Wooyoung dari 2PM, Jung Jinwoon dari 2AM, Youngjae dari GOT7, Dowoon dari DAY6";
          } else if(langType == "ja") {
            // 일본어 번역
            resultTitle = "JYPの顔タイプ";
            resultExplain = "#一重瞼、#魅力的なビジュアル、#柔らかな印象";
            resultCeleb = "JYPエンターテインメントの有名人：レイン、2PMのイ・ジュンホ、2PMのウヨン、2AMのジョン・ジヌン、GOT7のヨンジェ、DAY6のドウン";
          } else if(langType == "nl") {
            // 네덜란드어 번역
            resultTitle = "JYP Gezichtstype";
            resultExplain = "#Enkele Oogleden, #Aantrekkelijke Uitstraling, #Zachte Indruk";
            resultCeleb = "Beroemdheden van JYP Entertainment: Rain, Lee Junho van 2PM, Wooyoung van 2PM, Jung Jinwoon van 2AM, Youngjae van GOT7, Dowoon van DAY6";
          } else if(langType == "pl") {
            // 폴란드어 번역
            resultTitle = "Typ Twarzy JYP";
            resultExplain = "#Powieki Jednokrotne, #Urokliwe Wizualne, #Łagodne Wrażenie";
            resultCeleb = "Celebryci z JYP Entertainment: Rain, Lee Junho z 2PM, Wooyoung z 2PM, Jung Jinwoon z 2AM, Youngjae z GOT7, Dowoon z DAY6";
          } else if(langType == "pt") {
            // 포르투갈어 번역
            resultTitle = "Tipo de Rosto JYP";
            resultExplain = "#Pálpebras Monolids, #Visual Encantador, #Impressão Suave";
            resultCeleb = "Celebridades da JYP Entertainment: Rain, Lee Junho do 2PM, Wooyoung do 2PM, Jung Jinwoon do 2AM, Youngjae do GOT7, Dowoon do DAY6";
          } else if(langType == "ru") {
            // 러시아어 번역
            resultTitle = "Тип лица JYP";
            resultExplain = "#Моно-веки, #Очаровательная внешность, #Мягкое впечатление";
            resultCeleb = "Знаменитости из JYP Entertainment: Рейн, Ли Чжунхо из 2PM, Ву Ён из 2PM, Чон Чинун из 2AM, Йондже из GOT7, Довун из DAY6";
          } else if(langType == "tr") {
            // 터키어 번역
            resultTitle = "JYP Yüz Tipi";
            resultExplain = "#Tek Göz Kapakları, #Büyüleyici Görünüm, #Yumuşak İzlenim";
            resultCeleb = "JYP Eğlence Ünlüleri: Rain, 2PM'den Lee Junho, 2PM'den Wooyoung, 2AM'den Jung Jinwoon, GOT7'den Youngjae, DAY6'den Dowoon";
          } else if(langType == "uk") {
            // 우크라이나어 번역
            resultTitle = "Тип обличчя JYP";
            resultExplain = "#Моно-повіки, #Чарівна Зовнішність, #М'який Враження";
            resultCeleb = "Знаменитості від JYP Entertainment: Рейн, Лі Чжунхо з 2PM, Ву Ён з 2PM, Чон Чинун з 2AM, Йондже з GOT7, Довун з DAY6";
          } else if(langType == "vi") {
            // 베트남어 번역
            resultTitle = "Kiểu Mặt của JYP";
            resultExplain = "#Mắt Kép, #Visual Quyến Rũ, #Ấn Tượng Dịu Dàng";
            resultCeleb = "Các nghệ sĩ nổi tiếng thuộc công ty giải trí JYP: Rain, Lee Junho của 2PM, Wooyoung của 2PM, Jung Jinwoon của 2AM, Youngjae của GOT7, Dowoon của DAY6";
          } else if(langType == "zh") {
            // 중국어 번역
            resultTitle = "JYP脸型";
            resultExplain = "#单眼皮, #有魅力的外貌, #温柔的印象";
            resultCeleb = "JYP娱乐公司的名人：Rain，2PM的李俊昊，2PM的玉荣，2AM的郑振云，GOT7的燕宰，DAY6的道云";
          } else {
            // 영어 번역
            resultTitle = "JYP Face Type";
            resultExplain = "#Monolids, #Charming Visuals, #Gentle Impression";
            resultCeleb = "Celebrities from JYP Entertainment: Rain, 2PM's Lee Junho, 2PM's Wooyoung, 2AM's Jung Jinwoon, GOT7's Youngjae, DAY6's Dowoon";
          }
        } else {
          resultTitle = "JYP얼굴상";
          resultExplain = "#무쌍커풀, #매력있는 비주얼 #부드러운 인상";
          resultCeleb = "JYP출신 연예인: 비, 2PM 이준호, 2PM 우영, 2AM 정진운, GOT7 영재, DAY6 도운";
        }
        break;
      case "yg":
        if(!langType == "" || !langType == null || !langType == "ko") {
          if(langType == "en") {
          // 영어 번역
          resultTitle = "YG Face Type";
          resultExplain = "#Distinctive Visuals, #Hip-hop Style, #Playful";
          resultCeleb = "Celebrities from YG Entertainment: BIGBANG's G-Dragon, BIGBANG's Taeyang, BIGBANG's Daesung, WINNER's Song Minho, WINNER's Kang Seungyoon, iKON's B.I, iKON's Bobby";
          } else if(langType == "de") {
          // 독일어 번역
          resultTitle = "YG Gesichtstyp";
          resultExplain = "#Besondere Optik, #Hip-hop Stil, #Verspielt";
          resultCeleb = "Berühmtheiten von YG Entertainment: G-Dragon von BIGBANG, Taeyang von BIGBANG, Daesung von BIGBANG, Song Minho von WINNER, Kang Seungyoon von WINNER, B.I von iKON, Bobby von iKON";
          } else if(langType == "es") {
          // 스페인어 번역
          resultTitle = "Tipo de Rostro de YG";
          resultExplain = "#Visuales Distintivos, #Estilo Hip-hop, #Travieso";
          resultCeleb = "Celebridades de YG Entertainment: G-Dragon de BIGBANG, Taeyang de BIGBANG, Daesung de BIGBANG, Song Minho de WINNER, Kang Seungyoon de WINNER, B.I de iKON, Bobby de iKON";
          } else if(langType == "fr") {
          // 프랑스어 번역
          resultTitle = "Type de Visage de YG";
          resultExplain = "#Visuels Distinctifs, #Style Hip-hop, #Esprit Facétieux";
          resultCeleb = "Célébrités de YG Entertainment: G-Dragon de BIGBANG, Taeyang de BIGBANG, Daesung de BIGBANG, Song Minho de WINNER, Kang Seungyoon de WINNER, B.I de iKON, Bobby de iKON";
          } else if(langType == "id") {
          // 인도네시아어 번역
          resultTitle = "Tipe Wajah YG";
          resultExplain = "#Visual Khas, #Gaya Hip-hop, #Nakal";
          resultCeleb = "Selebriti dari YG Entertainment: G-Dragon dari BIGBANG, Taeyang dari BIGBANG, Daesung dari BIGBANG, Song Minho dari WINNER, Kang Seungyoon dari WINNER, B.I dari iKON, Bobby dari iKON";
          } else if(langType == "ja") {
          // 일본어 번역
          resultTitle = "YGの顔タイプ";
          resultExplain = "#個性的なビジュアル、#ヒップホップスタイル、#いたずらっ子";
          resultCeleb = "YGエンターテインメントの有名人：BIGBANGのG-ドラゴン、BIGBANGのタヨン、BIGBANGのデソン、WINNERのソン・ミンホ、WINNERのカン・スンユン、iKONのB.I、iKONのボビー";
          } else if(langType == "nl") {
          // 네덜란드어 번역
          resultTitle = "YG Gezichtstype";
          resultExplain = "#Opvallende Uitstraling, #Hip-hop Stijl, #Speels";
          resultCeleb = "Beroemdheden van YG Entertainment: G-Dragon van BIGBANG, Taeyang van BIGBANG, Daesung van BIGBANG, Song Minho van WINNER, Kang Seungyoon van WINNER, B.I van iKON, Bobby van iKON";
          } else if(langType == "pl") {
          // 폴란드어 번역
          resultTitle = "Typ Twarzy YG";
          resultExplain = "#Charakterystyczna Wizualizacja, #Styl Hip-hop, #Figlarny";
          resultCeleb = "Celebryci z YG Entertainment: G-Dragon z BIGBANG, Taeyang z BIGBANG, Daesung z BIGBANG, Song Minho z WINNER, Kang Seungyoon z WINNER, B.I z iKON, Bobby z iKON";
          } else if(langType == "pt") {
          // 포르투갈어 번역
          resultTitle = "Tipo de Rosto YG";
          resultExplain = "#Visuais Distintos, #Estilo Hip-hop, #Traquinas";
          resultCeleb = "Celebridades da YG Entertainment: G-Dragon do BIGBANG, Taeyang do BIGBANG, Daesung do BIGBANG, Song Minho do WINNER, Kang Seungyoon do WINNER, B.I do iKON, Bobby do iKON";
          } else if(langType == "ru") {
          // 러시아어 번역
          resultTitle = "Тип лица YG";
          resultExplain = "#Выразительная внешность, #Хип-хоп стиль, #Шалун";
          resultCeleb = "Знаменитости из YG Entertainment: G-Dragon из BIGBANG, Taeyang из BIGBANG, Daesung из BIGBANG, Song Minho из WINNER, Kang Seungyoon из WINNER, B.I из iKON, Bobby из iKON";
          } else if(langType == "tr") {
          // 터키어 번역
          resultTitle = "YG Yüz Tipi";
          resultExplain = "#Belirgin Görünüm, #Hip-hop Tarzı, #Şakacı";
          resultCeleb = "YG Eğlence Ünlüleri: BIGBANG'den G-Dragon, BIGBANG'den Taeyang, BIGBANG'den Daesung, WINNER'dan Song Minho, WINNER'dan Kang Seungyoon, iKON'dan B.I, iKON'dan Bobby";
          } else if(langType == "uk") {
          // 우크라이나어 번역
          resultTitle = "Тип обличчя YG";
          resultExplain = "#Характерний Вигляд, #Стиль Хіп-хоп, #Жартівливий";
          resultCeleb = "Знаменитості від YG Entertainment: G-Dragon з BIGBANG, Taeyang з BIGBANG, Daesung з BIGBANG, Song Minho з WINNER, Kang Seungyoon з WINNER, B.I з iKON, Bobby з iKON";
          } else if(langType == "vi") {
          // 베트남어 번역
          resultTitle = "Kiểu Mặt của YG";
          resultExplain = "#Visual Đặc biệt, #Phong cách Hip-hop, #Trẻ trung";
          resultCeleb = "Các nghệ sĩ nổi tiếng thuộc công ty giải trí YG: G-Dragon của BIGBANG, Taeyang của BIGBANG, Daesung của BIGBANG, Song Minho của WINNER, Kang Seungyoon của WINNER, B.I của iKON, Bobby của iKON";
          } else if(langType == "zh") {
          // 중국어 번역
          resultTitle = "YG脸型";
          resultExplain = "#个性化外貌, #嘻哈风格, #顽皮";
          resultCeleb = "YG娱乐公司的名人：BIGBANG的G-Dragon，BIGBANG的太阳，BIGBANG的大胜，WINNER的宋旻浩，WINNER的姜胜允，iKON的B.I，iKON的Bobby";
          } else {
          // 영어 번역
          resultTitle = "YG Face Type";
          resultExplain = "#Distinctive Visuals, #Hip-hop Style, #Playful";
          resultCeleb = "Celebrities from YG Entertainment: BIGBANG's G-Dragon, BIGBANG's Taeyang, BIGBANG's Daesung, WINNER's Song Minho, WINNER's Kang Seungyoon, iKON's B.I, iKON's Bobby";
          }
        } else {
          resultTitle = "YG얼굴상";
          resultExplain = "#개성있는 비주얼 #힙합스타일 #장난꾸러기";
          resultCeleb = "YG출신 연예인: 빅뱅 지드래곤, 빅뱅 태양, 빅뱅 대성, 위너 송민호, 위너 강승윤, 아이콘 비아이, 아이콘 바비";
        }
        break;
      default:
        resultTitle = "알수없음";
        resultExplain = "";
        resultCeleb = "";
    }
  } else {
    switch (prediction[0].className) {
      case "sm":
        if(!langType == "" || !langType == null || !langType == "ko") {
          if(langType == "en") {
          // 영어 번역
          resultTitle = "SM Face Type";
          resultExplain = "#Bunny-like Face, #Ultimate Visual, #Bright Impression";
          resultCeleb = "Celebrities from SM Entertainment: Seo Hyun-jin, Lee Yeon-hee, f(x)'s Sulli, Girls' Generation's Taeyeon, Red Velvet's Irene, aespa's Winter, aespa's Karina";

          } else if(langType == "de") {
          // 독일어 번역
          resultTitle = "SM Gesichtstyp";
          resultExplain = "#Hasenartiges Gesicht, #Ultimatives Aussehen, #Heller Eindruck";
          resultCeleb = "Berühmtheiten von SM Entertainment: Seo Hyun-jin, Lee Yeon-hee, f(x)'s Sulli, Girls' Generation's Taeyeon, Red Velvet's Irene, aespa's Winter, aespa's Karina";

          } else if(langType == "es") {
          // 스페인어 번역
          resultTitle = "Tipo de Rostro de SM";
          resultExplain = "#Rostro de Conejo, #Visual Definitivo, #Impresión Brillante";
          resultCeleb = "Celebridades de SM Entertainment: Seo Hyun-jin, Lee Yeon-hee, Sulli de f(x), Taeyeon de Girls' Generation, Irene de Red Velvet, Winter de aespa, Karina de aespa";

          } else if(langType == "fr") {
          // 프랑스어 번역
          resultTitle = "Type de Visage SM";
          resultExplain = "#Visage de Lapin, #Visuel Ultime, #Impression Lumineuse";
          resultCeleb = "Célébrités de SM Entertainment: Seo Hyun-jin, Lee Yeon-hee, Sulli de f(x), Taeyeon de Girls' Generation, Irene de Red Velvet, Winter de aespa, Karina de aespa";

          } else if(langType == "id") {
          // 인도네시아어 번역
          resultTitle = "Tipe Wajah SM";
          resultExplain = "#Wajah Kelinci, #Visual Ultimate, #Impresi Cerah";
          resultCeleb = "Selebriti dari SM Entertainment: Seo Hyun-jin, Lee Yeon-hee, Sulli dari f(x), Taeyeon dari Girls' Generation, Irene dari Red Velvet, Winter dari aespa, Karina dari aespa";

          } else if(langType == "ja") {
          // 일본어 번역
          resultTitle = "SMの顔タイプ";
          resultExplain = "#ウサギのような顔、#究極のビジュアル、#明るい印象";
          resultCeleb = "SMエンターテインメントの有名人：ソ・ヒョンジン、イ・ヨニ、f(x)のスルギ、少女時代のテヨン、Red Velvetのアイリーン、aespaのウィンター、aespaのカリーナ";

          } else if(langType == "nl") {
          // 네덜란드어 번역
          resultTitle = "SM Gezichtstype";
          resultExplain = "#Konijnachtig Gezicht, #Ultiem Visueel, #Heldere Indruk";
          resultCeleb = "Beroemdheden van SM Entertainment: Seo Hyun-jin, Lee Yeon-hee, Sulli van f(x), Taeyeon van Girls' Generation, Irene van Red Velvet, Winter van aespa, Karina van aespa";

          } else if(langType == "pl") {
          // 폴란드어 번역
          resultTitle = "Typ Twarzy SM";
          resultExplain = "#Twarz Królika, #Ostateczny Wygląd, #Jasne Wrażenie";
          resultCeleb = "Celebryci z SM Entertainment: Seo Hyun-jin, Lee Yeon-hee, Sulli z f(x), Taeyeon z Girls' Generation, Irene z Red Velvet, Winter z aespa, Karina z aespa";

          } else if(langType == "pt") {
          // 포르투갈어 번역
          resultTitle = "Tipo de Rosto SM";
          resultExplain = "#Rosto de Coelho, #Visual Definitivo, #Impressão Brilhante";
          resultCeleb = "Celebridades da SM Entertainment: Seo Hyun-jin, Lee Yeon-hee, Sulli do f(x), Taeyeon do Girls' Generation, Irene do Red Velvet, Winter do aespa, Karina do aespa";

          } else if(langType == "ru") {
          // 러시아어 번역
          resultTitle = "Тип лица SM";
          resultExplain = "#Лицо Кролика, #Воплощение Красоты, #Светлое Впечатление";
          resultCeleb = "Знаменитости из SM Entertainment: Со Хёнджин, Ли Ёнхи, Sulli из f(x), Тэён из Girls' Generation, Айрин из Red Velvet, Винтер из aespa, Карина из aespa";

          } else if(langType == "tr") {
          // 터키어 번역
          resultTitle = "SM Yüz Tipi";
          resultExplain = "#Tavşan Benzeri Yüz, #Mükemmel Görünüm, #Parlak İzlenim";
          resultCeleb = "SM Eğlence Ünlüleri: Seo Hyun-jin, Lee Yeon-hee, f(x)'in Sulli, Girls' Generation'dan Taeyeon, Red Velvet'den Irene, aespa'dan Winter, aespa'dan Karina";

          } else if(langType == "uk") {
          // 우크라이나어 번역
          resultTitle = "Тип обличчя SM";
          resultExplain = "#Обличчя Зайця, #Найкращий Вигляд, #Світлий Враження";
          resultCeleb = "Знаменитості від SM Entertainment: Сео Хьонджін, Лі Ёнхі, Sulli з f(x), Taeyeon з Girls' Generation, Irene з Red Velvet, Winter з aespa, Karina з aespa";

          } else if(langType == "vi") {
          // 베트남어 번역
          resultTitle = "Kiểu Mặt của SM";
          resultExplain = "#Gương mặt giống thỏ, #Visual tối ưu, #Ấn tượng sáng";
          resultCeleb = "Các nghệ sĩ nổi tiếng thuộc công ty giải trí SM: Seo Hyun-jin, Lee Yeon-hee, Sulli của f(x), Taeyeon của Girls' Generation, Irene của Red Velvet, Winter của aespa, Karina của aespa";

          } else if(langType == "zh") {
          // 중국어 번역
          resultTitle = "SM脸型";
          resultExplain = "#兔子般的脸型, #终极视觉, #明亮印象";
          resultCeleb = "SM娱乐公司的名人：徐玄振，李妍希，f(x)的金秀荣，少女时代的太妍，Red Velvet的Irene，aespa的Winter，aespa的Karina";
          } else {
          // 영어 번역
          resultTitle = "SM Face Type";
          resultExplain = "#Bunny-like Face, #Ultimate Visual, #Bright Impression";
          resultCeleb = "Celebrities from SM Entertainment: Seo Hyun-jin, Lee Yeon-hee, f(x)'s Sulli, Girls' Generation's Taeyeon, Red Velvet's Irene, aespa's Winter, aespa's Karina";
          }
        } else {
          resultTitle = "SM얼굴상";
          resultExplain = "#토끼상 #최강 비주얼 #밝은 인상";
          resultCeleb = "SM출신 연예인: 서현진, 이연희, FX설리, 소녀시대 태연, 래드벨벳 아이린, 에스파 윈터, 에스파 카리나";
        }
        break;
      case "jyp":
        if(!langType == "" || !langType == null || !langType == "ko") {
          if(langType == "en") {
          // 영어 번역
          resultTitle = "JYP Face Type";
          resultExplain = "#Fox-like Face, #Charming Visual";
          resultCeleb = "Celebrities from JYP Entertainment: Wonder Girls Ahn So-hee, TWICE Dahyun, TWICE Sana, TWICE Tzuyu, ITZY Yeji, ITZY Chaeryeong, NMIXX Sullyoon";

          } else if(langType == "de") {
          // 독일어 번역
          resultTitle = "JYP Gesichtstyp";
          resultExplain = "#Fuchsgesicht, #Charmantes Aussehen";
          resultCeleb = "Berühmtheiten von JYP Entertainment: Ahn So-hee von Wonder Girls, Dahyun von TWICE, Sana von TWICE, Tzuyu von TWICE, Yeji von ITZY, Chaeryeong von ITZY, NMIXX Sullyoon";

          } else if(langType == "es") {
          // 스페인어 번역
          resultTitle = "Tipo de Rostro de JYP";
          resultExplain = "#Cara de Zorro, #Atractivo Visual";
          resultCeleb = "Celebridades de JYP Entertainment: Ahn So-hee de Wonder Girls, Dahyun de TWICE, Sana de TWICE, Tzuyu de TWICE, Yeji de ITZY, Chaeryeong de ITZY, NMIXX Sullyoon";

          } else if(langType == "fr") {
          // 프랑스어 번역
          resultTitle = "Type de Visage de JYP";
          resultExplain = "#Visage de Renard, #Visuel Charmant";
          resultCeleb = "Célébrités de JYP Entertainment: Ahn So-hee des Wonder Girls, Dahyun de TWICE, Sana de TWICE, Tzuyu de TWICE, Yeji d'ITZY, Chaeryeong d'ITZY, NMIXX Sullyoon";

          } else if(langType == "id") {
          // 인도네시아어 번역
          resultTitle = "Tipe Wajah JYP";
          resultExplain = "#Wajah Rubah, #Visual Menawan";
          resultCeleb = "Selebriti dari JYP Entertainment: Ahn So-hee dari Wonder Girls, Dahyun dari TWICE, Sana dari TWICE, Tzuyu dari TWICE, Yeji dari ITZY, Chaeryeong dari ITZY, NMIXX Sullyoon";

          } else if(langType == "ja") {
          // 일본어 번역
          resultTitle = "JYPの顔タイプ";
          resultExplain = "#キツネのような顔、#魅力的なビジュアル";
          resultCeleb = "JYPエンターテインメントの有名人：ワンダーガールズのアン・ソヒ、TWICEのダヒョン、TWICEのサナ、TWICEのツウィ、ITZYのイェジ、ITZYのチェリョン、NMIXX スルリ";

          } else if(langType == "nl") {
          // 네덜란드어 번역
          resultTitle = "JYP Gezichtstype";
          resultExplain = "#Vosachtig Gezicht, #Betoverende Uitstraling";
          resultCeleb = "Beroemdheden van JYP Entertainment: Ahn So-hee van Wonder Girls, Dahyun van TWICE, Sana van TWICE, Tzuyu van TWICE, Yeji van ITZY, Chaeryeong van ITZY, NMIXX Sullyoon";

          } else if(langType == "pl") {
          // 폴란드어 번역
          resultTitle = "Typ Twarzy JYP";
          resultExplain = "#Twarz Lis, #Urokliwe Wrażenie";
          resultCeleb = "Celebryci z JYP Entertainment: Ahn So-hee z Wonder Girls, Dahyun z TWICE, Sana z TWICE, Tzuyu z TWICE, Yeji z ITZY, Chaeryeong z ITZY, NMIXX Sullyoon";

          } else if(langType == "pt") {
          // 포르투갈어 번역
          resultTitle = "Tipo de Rosto JYP";
          resultExplain = "#Rosto de Raposa, #Visual Encantador";
          resultCeleb = "Celebridades da JYP Entertainment: Ahn So-hee do Wonder Girls, Dahyun do TWICE, Sana do TWICE, Tzuyu do TWICE, Yeji do ITZY, Chaeryeong do ITZY, NMIXX Sullyoon";

          } else if(langType == "ru") {
          // 러시아어 번역
          resultTitle = "Тип лица JYP";
          resultExplain = "#Лицо Лисы, #Очаровательный Внешний Вид";
          resultCeleb = "Знаменитости из JYP Entertainment: Ан Сохи из Wonder Girls, Дахьён из TWICE, Сана из TWICE, Цзюю из TWICE, Еджи из ITZY, Чхэрён из ITZY, NMIXX Сулиюн";

          } else if(langType == "tr") {
          // 터키어 번역
          resultTitle = "JYP Yüz Tipi";
          resultExplain = "#Tavşan Benzeri Yüz, #Çekici Görünüm";
          resultCeleb = "JYP Eğlence Ünlüleri: Wonder Girls'den Ahn So-hee, TWICE'dan Dahyun, TWICE'dan Sana, TWICE'dan Tzuyu, ITZY'den Yeji, ITZY'den Chaeryeong, NMIXX Sullyoon";

          } else if(langType == "uk") {
          // 우크라이나어 번역
          resultTitle = "Тип обличчя JYP";
          resultExplain = "#Обличчя Лисиці, #Чарівний Зовнішній Вигляд";
          resultCeleb = "Знаменитості від JYP Entertainment: Ан Сохі з Wonder Girls, Дахьон з TWICE, Сана з TWICE, Цзюю з TWICE, Еджи з ITZY, Чхерьон з ITZY, NMIXX Суліюн";

          } else if(langType == "vi") {
          // 베트남어 번역
          resultTitle = "Kiểu Mặt của JYP";
          resultExplain = "#Gương Mặt Giống Cáo, #Visual Quyến Rũ";
          resultCeleb = "Các nghệ sĩ nổi tiếng thuộc công ty giải trí JYP: Ahn So-hee của Wonder Girls, Dahyun của TWICE, Sana của TWICE, Tzuyu của TWICE, Yeji của ITZY, Chaeryeong của ITZY, NMIXX Sullyoon";

          } else if(langType == "zh") {
          // 중국어 번역
          resultTitle = "JYP脸型";
          resultExplain = "#狐狸般的脸型, #迷人的外貌";
          resultCeleb = "JYP娱乐公司的名人：Wonder Girls的安素熙，TWICE的多贤，TWICE的莎娜，TWICE的子瑜，ITZY的藝智，ITZY的采玲，NMIXX 舒莉";
          } else {
          // 영어 번역
          resultTitle = "JYP Face Type";
          resultExplain = "#Fox-like Face, #Charming Visual";
          resultCeleb = "Celebrities from JYP Entertainment: Wonder Girls' Ahn So-hee, TWICE's Dahyun, TWICE's Sana, TWICE's Tzuyu, ITZY's Yeji, ITZY's Chaeryeong, NMIXX Sullyoon";
          }
        } else {
          resultTitle = "JYP얼굴상";
          resultExplain = "#여우상 #매력있는 비주얼";
          resultCeleb = "JYP출신 연예인: 원더걸스 안소희, 트와이스 다현, 트와이스 사나, 트와이스 쯔위, ITZY 예지, ITZY 채령, 엔믹스 설윤";
        }
        break;
      case "yg":
        if(!langType == "" || !langType == null || !langType == "ko") {
          if(langType == "en") {
          // 영어 번역
          resultTitle = "YG Face Type";
          resultExplain = "#Cat-like Face, #Sophisticated Visual";
          resultCeleb = "Celebrities from YG Entertainment: 2NE1's Sandara Park, BLACKPINK's Jennie, BLACKPINK's Lisa, BLACKPINK's Jisoo, Jeon Somi";
          } else if(langType == "de") {
          // 독일어 번역
          resultTitle = "YG Gesichtstyp";
          resultExplain = "#Katzenartiges Gesicht, #Elegantes Aussehen";
          resultCeleb = "Berühmtheiten von YG Entertainment: Sandara Park von 2NE1, Jennie von BLACKPINK, Lisa von BLACKPINK, Jisoo von BLACKPINK, Jeon Somi";

          } else if(langType == "es") {
          // 스페인어 번역
          resultTitle = "Tipo de Rostro YG";
          resultExplain = "#Rostro de Gato, #Visual Sofisticado";
          resultCeleb = "Celebridades de YG Entertainment: Sandara Park de 2NE1, Jennie de BLACKPINK, Lisa de BLACKPINK, Jisoo de BLACKPINK, Jeon Somi";

          } else if(langType == "fr") {
          // 프랑스어 번역
          resultTitle = "Type de Visage YG";
          resultExplain = "#Visage de Chat, #Visuel Sophistiqué";
          resultCeleb = "Célébrités de YG Entertainment: Sandara Park de 2NE1, Jennie de BLACKPINK, Lisa de BLACKPINK, Jisoo de BLACKPINK, Jeon Somi";

          } else if(langType == "id") {
          // 인도네시아어 번역
          resultTitle = "Tipe Wajah YG";
          resultExplain = "#Wajah Mirip Kucing, #Visual Elegan";
          resultCeleb = "Selebriti dari YG Entertainment: Sandara Park dari 2NE1, Jennie dari BLACKPINK, Lisa dari BLACKPINK, Jisoo dari BLACKPINK, Jeon Somi";

          } else if(langType == "ja") {
          // 일본어 번역
          resultTitle = "YG顔タイプ";
          resultExplain = "#猫のような顔、#洗練されたビジュアル";
          resultCeleb = "YGエンターテインメントの有名人：2NE1のSandara Park、BLACKPINKのJennie、BLACKPINKのLisa、BLACKPINKのJisoo、Lee Hi、Jeon Somi";

          } else if(langType == "nl") {
          // 네덜란드어 번역
          resultTitle = "YG Gezichtstype";
          resultExplain = "#Katachtig Gezicht, #Verfijnde Uitstraling";
          resultCeleb = "Beroemdheden van YG Entertainment: Sandara Park van 2NE1, Jennie van BLACKPINK, Lisa van BLACKPINK, Jisoo van BLACKPINK, Jeon Somi";

          } else if(langType == "pl") {
          /// 폴란드어 번역
          resultTitle = "Typ Twarzy YG";
          resultExplain = "#Twarz Kociego Typu, #Wyrafinowany Wygląd";
          resultCeleb = "Celebryci z YG Entertainment: Sandara Park z 2NE1, Jennie z BLACKPINK, Lisa z BLACKPINK, Jisoo z BLACKPINK, Jeon Somi";

          } else if(langType == "pt") {
          // 포르투갈어 번역
          resultTitle = "Tipo de Rosto YG";
          resultExplain = "#Rosto Estilo Gato, #Visual Sofisticado";
          resultCeleb = "Celebridades da YG Entertainment: Sandara Park do 2NE1, Jennie do BLACKPINK, Lisa do BLACKPINK, Jisoo do BLACKPINK, Jeon Somi";

          } else if(langType == "ru") {
          // 러시아어 번역
          resultTitle = "Тип лица YG";
          resultExplain = "#Лицо, похожее на кошку, #Стильный образ";
          resultCeleb = "Знаменитости из YG Entertainment: Sandara Park из 2NE1, Jennie из BLACKPINK, Lisa из BLACKPINK, Jisoo из BLACKPINK, Jeon Somi";

          } else if(langType == "tr") {
          // 터키어 번역
          resultTitle = "YG Yüz Tipi";
          resultExplain = "#Kedi Benzeri Yüz, #Zarif Görünüm";
          resultCeleb = "YG Eğlence Ünlüleri: 2NE1'den Sandara Park, BLACKPINK'ten Jennie, BLACKPINK'ten Lisa, BLACKPINK'ten Jisoo, Jeon Somi";

          } else if(langType == "uk") {
          // 우크라이나어 번역
          resultTitle = "YG Тип обличчя";
          resultExplain = "#Обличчя Кота, #Вишуканий Вигляд";
          resultCeleb = "Знаменитості від YG Entertainment: Sandara Park з 2NE1, Jennie з BLACKPINK, Lisa з BLACKPINK, Jisoo з BLACKPINK, Jeon Somi";

          } else if(langType == "vi") {
          // 베트남어 번역
          resultTitle = "Kiểu Mặt YG";
          resultExplain = "#Khuôn mặt giống mèo, #Visual tinh tế";
          resultCeleb = "Các nghệ sĩ nổi tiếng thuộc công ty giải trí YG: Sandara Park của 2NE1, Jennie của BLACKPINK, Lisa của BLACKPINK, Jisoo của BLACKPINK, Jeon Somi";

          } else if(langType == "zh") {
          // 중국어 번역
          resultTitle = "YG脸型";
          resultExplain = "#猫状脸型, #高级视觉";
          resultCeleb = "YG娱乐公司的名人：2NE1的Sandara Park，BLACKPINK的Jennie，BLACKPINK的Lisa，BLACKPINK的Jisoo, 全素美";
          } else {
          // 영어 번역
          resultTitle = "YG Face Type";
          resultExplain = "#Cat-like Face, #Sophisticated Visual";
          resultCeleb = "Celebrities from YG Entertainment: 2NE1's Sandara Park, BLACKPINK's Jennie, BLACKPINK's Lisa, BLACKPINK's Jisoo, Jeon Somi";
          }
        } else {
          resultTitle = "YG얼굴상";
          resultExplain = "#고양이상 #고급스러운 비주얼";
          resultCeleb = "YG출신 연예인: 2NE1 산다라박, 블랙핑크 제니, 블랙핑크 리사, 블랙핑크 지수, 전소미";
        }
        break;
      default:
        resultTitle = "알수없음";
        resultExplain = "";
        resultCeleb = "";
    }
  }
  // 1차 결과: 소속사 이름과 퍼센트 + 전체 무료 매칭률 표시
  var topPercent = Math.round(prediction[0].probability * 100);
  // 1차 결과 표시 (작은 이미지 아래)
  var resultTitleEl = document.getElementById('result-title');
  var resultPercentEl = document.getElementById('result-percent');
  if (resultTitleEl) resultTitleEl.textContent = resultTitle;
  if (resultPercentEl) resultPercentEl.textContent = topPercent + '%';

  var resultExplainEl = document.getElementById('result-explain');
  if (resultExplainEl) {
    resultExplainEl.textContent = resultExplain || '';
    resultExplainEl.hidden = !resultExplain;
  }

  // 기존 result-messege 숨김 처리 (하위 호환)
  var resultMsgEl = document.querySelector('.result-messege');
  if (resultMsgEl) resultMsgEl.style.display = 'none';
  
// T1.2: 결과 이미지 저장/공유를 위한 전역 변수 설정
  currentAgency = prediction[0].className;
  currentResultTitle = resultTitle;
  currentResultExplain = resultExplain;
  var selectedGender = document.getElementById('gender').checked ? 'male' : 'female';
  var representativeArtists = renderRepresentativeArtists(currentAgency, selectedGender);
  currentResultCeleb = representativeArtists.length ? representativeArtists.map(function(artist) {
    return getRepresentativeArtistName(artist) + ' (' + artist.group + ')';
  }).join(', ') : resultCeleb;
  // T1.10: AI 예측 결과 배열 저장 (퍼센트 바 차트용)
  var supportedPredictions = prediction.filter(function(p) {
    return p.className === 'sm' || p.className === 'jyp' || p.className === 'yg';
  });
  currentPredictions = supportedPredictions.map(function(p) {
    return {
      agency: p.className,
      percent: Math.round(p.probability * 100)
    };
  });

  moveRetryButtonBelowReportCta();
  renderFreeAgencyRanking(currentPredictions);
  
  var barWidth;

  // 모든 소속사 매칭률은 무료 결과 화면에서 바로 표시한다.
  for (let i = 0; i < supportedPredictions.length && i < labelContainer.children.length; i++) {
    if (supportedPredictions[i].probability.toFixed(2) > 0.1) {
      barWidth = Math.round(supportedPredictions[i].probability.toFixed(2) * 100) + "%";
    } else if (supportedPredictions[i].probability.toFixed(2) >= 0.01) {
      barWidth = "4%"
    } else {
      barWidth = "2%"
    }
    var labelTitle;
    switch (supportedPredictions[i].className) {
        case "sm":
          labelTitle = "SM";
          break;
        case "jyp":
          labelTitle = "JYP";
          break;
        case "yg":
          labelTitle = "YG";
          break;
        default:
          labelTitle = "알수없음";
    }
    var label = "<div class='agency-label d-flex align-items-center'>" + labelTitle + "</div>"
    var bar = "<div class='bar-container'><div class='" + supportedPredictions[i].className + "-box'></div><div class='d-flex justify-content-center align-items-center " + supportedPredictions[i].className + "-bar' style='width: " + barWidth + "'><span class='d-block percent-text'>" + Math.round(supportedPredictions[i].probability.toFixed(2) * 100) + "%</span></div></div>"
    labelContainer.children[i].innerHTML = label + bar;

    // const classPrediction =
    //     resultName + ": " + prediction[i].probability.toFixed(2);
    // labelContainer.childNodes[i].innerHTML = classPrediction;
  }

  window.KpopfaceFreeResult.save(selectedGender);
}

// The result is local to this tab and never passed to MoonyAuth. No upload or filename is persisted.
var freeLabels = {
  ko: ['무료 상세 결과 보기', '결과가 만료됐습니다. 사진을 선택해 무료로 다시 테스트하세요.'],
  en: ['View free details', 'Your result expired. Choose a photo to try again for free.'],
  ja: ['無料で詳細を見る', '結果の期限が切れました。写真を選んで無料で再テストできます。'],
  zh: ['免费查看详细结果', '结果已过期。请选择照片免费重试。'],
  es: ['Ver detalles gratis', 'El resultado ha caducado. Elige una foto para repetir la prueba gratis.'],
  fr: ['Voir les détails gratuits', 'Le résultat a expiré. Choisissez une photo pour refaire le test gratuitement.'],
  de: ['Kostenlose Details ansehen', 'Das Ergebnis ist abgelaufen. Wähle ein Foto und starte den Test erneut kostenlos.'],
  id: ['Lihat detail gratis', 'Hasil kedaluwarsa. Pilih foto untuk mencoba lagi secara gratis.'],
  vi: ['Xem chi tiết miễn phí', 'Kết quả đã hết hạn. Chọn ảnh để thử lại miễn phí.'],
  nl: ['Gratis details bekijken', 'Het resultaat is verlopen. Kies een foto om gratis opnieuw te testen.'],
  pl: ['Zobacz szczegóły za darmo', 'Wynik wygasł. Wybierz zdjęcie, aby powtórzyć test za darmo.'],
  pt: ['Ver detalhes grátis', 'O resultado expirou. Escolha uma foto para repetir o teste grátis.'],
  ru: ['Подробнее бесплатно', 'Срок действия результата истёк. Выберите фото, чтобы повторить тест бесплатно.'],
  tr: ['Ücretsiz ayrıntıları gör', 'Sonucun süresi doldu. Ücretsiz tekrar denemek için fotoğraf seçin.'],
  uk: ['Переглянути деталі безкоштовно', 'Термін дії результату минув. Виберіть фото, щоб безкоштовно повторити тест.']
};

window.KpopfaceFreeResult = (function () {
  var byId = function (id) { return document.getElementById(id); };
  var language = function () { return document.documentElement.lang || 'ko'; };

  function clear() {
    window.KpopfaceResultSecurity?.clearLocal();
    if (byId('free-restart')) byId('free-restart').hidden = true;
  }

  function renderDetails(agency, gender, open) {
    var detail = byId('free-detail');
    if (!detail) return;
    detail.querySelector('summary').textContent = (freeLabels[language()] || freeLabels.en)[0];
    detail.open = open;
    // Only bundled templates, selected by the normalized agency and gender.
    if (typeof VisualReports !== 'undefined') {
      byId('free-detail-report').innerHTML = VisualReports.getReportHTML(agency, gender);
    }
  }

  function save(gender) {
    renderDetails(currentAgency, gender, false);
    var data = {
      timestamp: Date.now(), gender: gender, results: currentPredictions,
      resultTitle: currentResultTitle, resultExplain: currentResultExplain, resultCeleb: currentResultCeleb
    };
    window.KpopfaceResultSecurity?.saveLocal(data);
  }

  function screen() {
    if (!currentAgency) return 'test';
    return byId('free-detail')?.open ? 'detail' : 'basic';
  }

  function restore(view) {
    if (view !== 'basic' && view !== 'detail') return;
    var result = window.KpopfaceResultSecurity?.readLocal();
    if (!result) {
      var restart = byId('free-restart');
      restart.textContent = (freeLabels[language()] || freeLabels.en)[1];
      restart.hidden = false;
      restart.focus();
      return;
    }
    langType = language() === 'ko' ? '' : language();
    currentAgency = result.results[0].agency;
    currentPredictions = result.results;
    currentResultTitle = result.resultTitle || currentAgency.toUpperCase();
    currentResultExplain = result.resultExplain;
    currentResultCeleb = result.resultCeleb;
    byId('gender').checked = result.gender === 'male';
    byId('result-title').textContent = currentResultTitle;
    byId('result-percent').textContent = currentPredictions[0].percent + '%';
    byId('result-explain').textContent = currentResultExplain;
    byId('result-explain').hidden = !currentResultExplain;
    document.querySelector('.image-upload-wrap').style.display = 'none';
    document.querySelector('.file-upload-content').style.display = 'block';
    document.querySelector('.result-image-wrap').style.display = 'none';
    byId('loading').style.display = 'none';
    byId('result-area').style.display = 'block';
    renderRepresentativeArtists(currentAgency, result.gender);
    renderFreeAgencyRanking(currentPredictions);
    renderDetails(currentAgency, result.gender, view === 'detail');
    moveRetryButtonBelowReportCta();
    // Deferred login restoration can precede DOMContentLoaded. Reserve the local
    // slot before measuring scroll so native anchoring cannot mimic a user move.
    reserveLocalAnalysisResultAdSlots();
    (view === 'detail' ? byId('free-detail') : byId('result-area')).scrollIntoView({block:'start'});
  }
  return { save: save, clear: clear, screen: screen, restore: restore };
}());

/**
 * 상세 분석 보기 (팝업 모달)
 * 15초 복합형 로딩 UI 후 상세 분석 결과 표시
 */
function fnShowDetailAnalysis() {
  var pendingData = sessionStorage.getItem('kpopface_pending_result');
  if (!pendingData) {
    alert('먼저 테스트를 완료해주세요!');
    return;
  }

  // 팝업 모달 표시
  var modal = document.getElementById('detail-modal');
  var modalAdWait = document.getElementById('modal-ad-wait');
  var modalResult = document.getElementById('modal-detail-result');

  if (modal) {
    // 모달을 body로 이동 (site-pusher의 transform 영향을 피하기 위해)
    if (modal.parentElement !== document.body) {
      document.body.appendChild(modal);
    }
    modal.style.display = 'flex';
    if (modalAdWait) modalAdWait.style.display = 'block';
    if (modalResult) modalResult.style.display = 'none';

    // 스캔 이미지를 유저 얼굴 이미지로 설정
    var faceImage = document.getElementById('face-image');
    var scanImage = document.getElementById('modal-scan-image');
    if (faceImage && scanImage && faceImage.src) {
      scanImage.src = faceImage.src;
    }

    // 분석 중 광고 동적 로드
    fnLoadDynamicAd('ad-analyzing-slot', '7822847481', 'auto');

    // 20초 동안 단계별 애니메이션
    var totalDuration = 20;
    var elapsed = 0;
    var currentStep = 0;
    var stepTimes = [0, 5, 10, 15]; // 각 단계 시작 시간 (초)

    var tips = getLoadingTips();
    var tipIndex = 0;

    // 초기 상태 설정
    fnUpdateModalStep(0, 'active');

    var modalTimer = setInterval(function() {
      elapsed++;
      var progress = Math.min((elapsed / totalDuration) * 100, 100);

      // 프로그레스 바 업데이트
      var progressFill = document.getElementById('modal-progress-fill');
      var progressText = document.getElementById('modal-progress-text');
      if (progressFill) progressFill.style.width = progress + '%';
      if (progressText) progressText.textContent = Math.floor(progress) + '%';

      // 단계 업데이트
      for (var i = stepTimes.length - 1; i >= 0; i--) {
        if (elapsed >= stepTimes[i] && currentStep < i + 1) {
          // 이전 단계 완료 처리
          if (currentStep > 0) {
            fnUpdateModalStep(currentStep, 'completed');
          }
          currentStep = i + 1;
          fnUpdateModalStep(currentStep, 'active');
          break;
        }
      }

      // 팁 변경 (3초마다)
      if (elapsed % 3 === 0) {
        tipIndex = (tipIndex + 1) % tips.length;
        var tipText = document.getElementById('modal-tip-text');
        if (tipText) tipText.textContent = tips[tipIndex];
      }

      // 완료
      if (elapsed >= totalDuration) {
        clearInterval(modalTimer);
        // 마지막 단계 완료 처리
        fnUpdateModalStep(4, 'completed');

        setTimeout(function() {
          if (modalAdWait) modalAdWait.style.display = 'none';
          fnDisplayDetailResult();
        }, 500);
      }
    }, 1000);
  }
}

/**
 * 모달 분석 단계 업데이트
 */
function fnUpdateModalStep(stepNum, status) {
  var stepEl = document.getElementById('step-' + stepNum);
  if (!stepEl) return;

  var iconEl = stepEl.querySelector('.step-icon');

  // 모든 클래스 초기화
  stepEl.classList.remove('active', 'completed');

  if (status === 'active') {
    stepEl.classList.add('active');
    if (iconEl) iconEl.textContent = '🔄';
  } else if (status === 'completed') {
    stepEl.classList.add('completed');
    if (iconEl) iconEl.textContent = '✅';
  }
}

/**
 * 상세 분석 모달 닫기
 */
function fnCloseDetailModal() {
  var modal = document.getElementById('detail-modal');
  if (modal) {
    modal.style.display = 'none';
  }
}

/**
 * 상세 분석 결과 표시 (팝업 모달 내부)
 */
function fnDisplayDetailResult() {
  var pendingData = sessionStorage.getItem('kpopface_pending_result');
  if (!pendingData) return;

  var resultData = window.KpopfaceResultSecurity &&
    window.KpopfaceResultSecurity.parseStoredResult(pendingData);
  if (!resultData) return;

  // 모달 결과 섹션 표시
  var modalResult = document.getElementById('modal-detail-result');
  if (modalResult) {
    modalResult.style.display = 'block';
  }

  // 결과 요약 표시 (소속사얼굴상, 해시태그, 연예인)
  var titleEl = document.getElementById('modal-result-title');
  var hashtagEl = document.getElementById('modal-result-hashtag');
  var celebEl = document.getElementById('modal-result-celeb');

  if (titleEl && resultData.resultTitle) {
    titleEl.textContent = resultData.resultTitle;
  }
  if (hashtagEl && resultData.resultExplain) {
    hashtagEl.textContent = resultData.resultExplain;
  }
  if (celebEl && resultData.resultCeleb) {
    celebEl.textContent = resultData.resultCeleb;
  }

  // 전체 소속사 순위 표시 (모달 내부)
  var rankingList = document.getElementById('modal-ranking-list');
  if (rankingList && resultData.results) {
    var agencyNames = window.KpopfaceResultSecurity.agencyNames;
    var rankingHtml = '';

    resultData.results.forEach(function(item) {
      rankingHtml += '<div class="agency-rank-item">';
      rankingHtml += '<div class="agency-rank-label">' + agencyNames[item.agency] + '</div>';
      rankingHtml += '<div class="agency-rank-bar-container">';
      rankingHtml += '<div class="agency-rank-bar ' + item.agency + '" style="width: ' + item.percent + '%"></div>';
      rankingHtml += '</div>';
      rankingHtml += '<div class="agency-rank-percent">' + item.percent + '%</div>';
      rankingHtml += '</div>';
    });
    rankingList.innerHTML = rankingHtml;
  }

  // 비주얼 리포트 표시 (모달 내부)
  var reportContainer = document.getElementById('modal-visual-report');
  if (reportContainer && typeof VisualReports !== 'undefined') {
    var topAgency = resultData.results[0].agency;
    var gender = resultData.gender;
    var reportHtml = VisualReports.getReportHTML(topAgency, gender);
    reportContainer.innerHTML = reportHtml;
  }

  // 상세 결과 광고 동적 로드
  fnLoadDynamicAd('ad-detail-slot', '3138863990', 'auto');
}
