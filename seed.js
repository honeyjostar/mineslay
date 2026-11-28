// Стартовые данные. Загружаются ОДИН раз — когда база пустая.
// Дальше всё меняется через админку (/admin).

module.exports = {
  groups: [
    {
      title: "Центральные номинации", cols: 2,
      nominations: [
        { title: "Сильнейший Майнкрафтер", icon: "/noms/king.webp",
          nominees: ["zhekach", "sekundo4ka", "Tuchaaa", "kami_lotik", "glebbomj", "Magmust", "CharliVeil", "Vincery", "mirilop_"] },
        { title: "Сильнейшая Майнкрафтеша", icon: "/noms/queen.webp",
          nominees: ["Чайка", "Нната", "Альтера", "polinamory", "Айви", "kNeFf", "iRegrett"] }
      ]
    },
    {
      title: "Главные номинации", cols: 4,
      nominations: [
        { title: "Аурафармер", icon: "/noms/aura.webp",
          nominees: ["Блюик", "zhekach", "Gassdent", "Юпта", "Divain7"] },
        { title: "Душевный Ютубер", icon: "/noms/soul.webp",
          nominees: ["zhekach", "kami_lotik", "ТвистМайнкрафт", "Кастом", "Tuchaaa", "Gassdent", "Воронс", "Юпта", "Итзрокот", "Алексвайз", "Чайка", "Zerchu17", "Divain7"] },
        { title: "Настоящий Тиктокер", icon: "/noms/tiktok.webp",
          nominees: ["Gassdent", "Zerchu17", "ТимТикТок", "polinamory", "gahqe12"] },
        { title: "Сервер Года", icon: "/noms/server.webp",
          nominees: ["Spotlight", "Astrum", "feelz", "Чайхана", "Фан СМП", "Atlantis", "Geode SMP", "КОР"] }
      ]
    },
    {
      title: "Сильнейшие игроки", cols: 3, layout: "carousel",
      nominations: [
        { title: "Сильнейший SMPшер", icon: "/noms/smp.webp",
          nominees: ["zhekach", "Глебомж", "sekundo4ka", "Tuchaaa", "kami_lotik", "Aliazo", "Olivie_TV", "poilo_maka"] },
        { title: "Мастер Копейщик", icon: "/noms/spear.webp",
          nominees: ["Divain7", "zhekach", "StoneGeo"] },
        { title: "Повелитель Булавы", icon: "/noms/mace.webp",
          nominees: ["ImGodBruh", "YAR1LA_PLAYS", "zhekach", "Delue", "urgedcha1k", "iskatrew", "JO1L", "zeatt", "z3nizz", "Veyrinnek", "fourmalin", "ottorjenie", "dialfyyy", "CutieCatoverdos"] },
        { title: "Искрящийся Картер", icon: "/noms/cart.webp",
          nominees: ["QuickBaby", "Gassdent", "Froce161", "chill9rr"] },
        { title: "Бог Клинка", icon: "/noms/blade.webp",
          nominees: ["КопиаХД", "Gassdent", "Кастом", "Итзрокот", "OUTSOBER", "Дейп"] },
        { title: "Лучший Трапер", icon: "/noms/trap.webp",
          nominees: ["SmillMe", "Григо", "sekundo4ka", "Юпта"] }
      ]
    },
    {
      title: "Доп номинации", cols: 3, layout: "carousel",
      nominations: [
        { title: "Бесячий школьник", icon: "/noms/kid.webp",
          nominees: ["Мистер Дамир", "Комок", "Кеспо"] },
        { title: "Рейдж года", icon: "/noms/rage.webp",
          nominees: ["Бельмус и Дельмус на Лайвстиле", "Тима Блюика на Лайвстиле"] },
        { title: "Актёр года", icon: "/noms/actor.webp",
          nominees: ["zhekach", "Заквик", "ТвистМайнкрафт", "Гайдулян"] },
        { title: "Ролик года", icon: "/noms/video.webp",
          nominees: ["Сервер Брата — kami_lotik", "Оружие Бога — Туча+", "Броня Бога — Юпта", "Мафия 3 — Хоней", "Кака Цивилизация — Zerchu17"] },
        { title: "Ивент года", icon: "/noms/event.webp",
          nominees: ["RU Lifesteal WORLD", "Crown SMP", "Hunter SMP", "RU Strength SMP", "Ranked SMP"] },
        { title: "Завоз года", icon: "/noms/bucket.webp",
          nominees: ["Потоп Лайвстила от Девиана", "Прыжок Divain7 на стриме zhekach", "Бед Пигс", "Самокарт Топорика", "Самобед Смиллми", "Самокат Делуксе", "Искафем"] }
      ]
    }
  ],

  // Настройки сайта (всё меняется в админке)
  settings: {
    stage: "1",                 // 1 — первый этап, 2 — финал (двое лучших в каждой номинации)
    jury_weight: "30",          // сколько процентов итога дают голоса жюри
    results_public: "0",        // 1 — показать победителей на сайте
    event_at: "",               // дата и время церемонии, например 2026-12-30T19:00:00+03:00
    event_title: "Церемония MineSlay",
    stream_url: "", support_url: "", tg_url: "", vk_url: "", yt_url: "https://www.youtube.com/@Divain7",
    giveaway: { on: false, title: "Выиграй приз от MineSlay", text: "Войди на сайт и участвуй в розыгрыше. Победителя выберем случайно в день церемонии.", prize: "" },
    about_slides: [
      { title: "Что такое MineSlay", text: "Новогодняя премия Minecraft-сообщества. Лучших игроков, ютуберов, серверы и самые громкие моменты года выбирают зрители." },
      { title: "Кто номинанты", text: "Майнкрафтеры с YouTube-каналом до 200 тысяч подписчиков. Номинанта определяем по нику в Minecraft и каналу. Своего кандидата можно предложить прямо на сайте." },
      { title: "Как голосовать", text: "Войди, открой номинацию и выбери одного номинанта. Один голос в каждой номинации — до конца этапа его можно поменять." },
      { title: "Два этапа", text: "В первом этапе выбираем из всех номинантов. Двое лучших в каждой номинации выходят в финал." },
      { title: "Зрители и жюри", text: "Итог считается так: 70% — голоса зрителей, 30% — голоса жюри. Победителей объявим на церемонии." }
    ]
  },

  // Картинка у номинантов без своего фото — фиолетовый силуэт «инкогнито»
  defaultImg: "/people/unknown.png",

  // Ники, каналы и рендеры известных номинантов (подставляются во всех номинациях по имени)
  people: {
    "zhekach": { mc: "Zheca_ch", img: "/people/zheca.png" },
    "Юпта": { mc: "YPTA_", img: "/people/ypta.png" },
    "Воронс": { mc: "Worons", img: "/people/worons.png" },
    "Кастом": { mc: "Kastom", img: "/people/kastom.png" },
    "Divain7": { mc: "Divain7", yt: "https://www.youtube.com/@Divain7" }
  },

  // Спонсоры. tg — @username канала для проверки подписки (бот должен быть админом канала).
  // Ссылки-заглушки поменяй в админке.
  sponsors: [
    { name: "Divain7", descr: "YouTube-канал Divain7 — ролики и стримы.", url: "https://www.youtube.com/@Divain7", tg: "", check: 0, img: "/sponsors/divain7.png" },
    { name: "Kadro", descr: "Бесплатный видеоредактор — CapCut Pro, который работает в России.", url: "https://github.com/honeyjostar/kadro/releases/download/v1.1.0/Kadro-Setup-1.1.0.exe", tg: "@kadroOffical", check: 1, img: "/sponsors/kadro.png", banner: "/sponsors/kadro-top.webp" },
    { name: "Зерчу", descr: "Телеграм-канал Zerchu17.", url: "https://t.me/zerchu", tg: "@zerchu", check: 1, img: "/sponsors/zerchu.png" },
    { name: "Норвол", descr: "Телеграм-канал norvol_.", url: "https://t.me/norvol_translate", tg: "@norvol_translate", check: 1, img: "/sponsors/norvol.png" },
    { name: "Чайхана", descr: "Minecraft-сервер — партнёр премии.", url: "https://t.me/", tg: "", check: 0, img: "/sponsors/chaihana-logo.webp", banner: "/sponsors/chaihana-top.webp" },
    { name: "Spotlight", descr: "Minecraft-сервер — партнёр премии.", url: "https://t.me/", tg: "", check: 0, img: "/sponsors/spotlight.png" }
  ]
};
