/*
 * SPDX-FileCopyrightText: Copyright (c) 2026 Alexey Sedoykin
 * SPDX-License-Identifier: MIT
 */

Object.assign(globalThis.AIM_CONFIG, {
  titleLabels: [
    "{action} {title}", "{action}: {title}",
    ...["«»", '""', "“”", "„“", "‘’", "''"].flatMap(([open, close]) =>
      ["{action} ", "{action}: "].flatMap(prefix =>
        ["{title}", " {title} "].map(title => prefix + open + title + close))),
    "{title} löschen", "„{title}“ löschen", "{title} verwijderen", "{title} sil",
    "{title} मिटाएं", "{title} को मिटाएं", "{title} मिटाएँ", "{title} को मिटाएँ",
    "{title} মুছুন", "{title} মুছে ফেলুন", "{title} حذف کریں", "{title} को हटाएं",
    "{title} हटवा", "{title} કાઢી નાખો", "{title} ਮਿਟਾਓ", "{title} நீக்கு",
    "{title} తొలగించు", "{title} ಅಳಿಸಿ", "{title} ഇല്ലാതാക്കുക", "{title} را حذف کنید",
    "删除{title}", "删除“{title}”", "刪除{title}", "刪除「{title}」",
    "{title}を削除", "「{title}」を削除", "{title} 삭제", "{title}을 삭제", "{title}를 삭제"
  ],
  blockedLabels: [
    "Удалить все", "Удалить всё", "Удалить всю историю", "Удалить все чаты",
    "Удалить все диалоги", "Удалить историю", "Delete all", "Delete history",
    "Delete all chats", "Delete all threads", "Delete all conversations",
    "Slet alle", "Slet alt", "Alle löschen", "Alles löschen", "Alle Chats löschen", "Verlauf löschen",
    "Tout supprimer", "Supprimer tout", "Supprimer toutes les conversations", "Supprimer l’historique", "Supprimer l'historique",
    "Eliminar todo", "Eliminar todos", "Eliminar todos los chats", "Eliminar todas las conversaciones", "Eliminar historial",
    "Eliminar el historial", "Borrar todo", "Borrar historial", "Elimina tutto", "Elimina cronologia",
    "Excluir tudo", "Excluir todos", "Excluir todos os chats", "Excluir todas as conversas", "Excluir histórico", "Eliminar tudo",
    "Alles verwijderen", "Ta bort alla", "Radera allt", "Slett alle", "Slett alt", "Poista kaikki",
    "Usuń wszystko", "Usuń historię", "Smazat vše", "Összes törlése", "Tümünü sil", "Geçmişi sil",
    "Видалити все", "Видалити історію", "Șterge tot", "Șterge istoricul", "Διαγραφή όλων",
    "حذف الكل", "حذف الجميع", "حذف كل المحادثات", "حذف جميع المحادثات", "حذف السجل",
    "حذف همه", "حذف سابقه", "מחיקת הכול", "מחיקת הכל", "מחיקת ההיסטוריה",
    "सब मिटाएं", "सब मिटाएँ", "सभी मिटाएं", "सभी मिटाएँ", "सभी को मिटाएं", "सभी को मिटाएँ",
    "इतिहास मिटाएं", "इतिहास मिटाएँ", "सभी को हटाएं", "सभी हटाएं",
    "সব মুছুন", "সব মুছে ফেলুন", "سبھی حذف کریں", "سب حذف کریں", "सर्व हटवा", "બધું કાઢી નાખો",
    "ਸਭ ਮਿਟਾਓ", "அனைத்தையும் நீக்கு", "అన్నీ తొలగించు", "ಎಲ್ಲವನ್ನೂ ಅಳಿಸಿ", "എല്ലാം ഇല്ലാതാക്കുക",
    "Hapus semua", "Hapus histori", "Padam semua", "Xóa tất cả", "Xoá tất cả", "ลบทั้งหมด",
    "I-delete lahat", "I-delete ang lahat", "Futa zote", "Futa yote",
    "全部删除", "删除全部", "删除所有", "删除全部对话", "删除所有对话", "删除所有聊天", "删除历史记录",
    "全部刪除", "刪除全部", "刪除所有", "刪除全部對話", "刪除所有對話", "刪除所有聊天", "刪除記錄",
    "すべて削除", "すべてを削除", "すべてのチャットを削除", "履歴を削除", "모두 삭제", "전체 삭제", "기록 삭제"
  ],

  // Use only exact labels for deleting one chat.
  deleteLabels: [
    "Удалить", "Удалить чат", "Удалить диалог", "Удалить беседу", "Удалить цепочку",
    "Удалить ветку", "Удалить обсуждение", "Удалить цепочку сообщений", "Удалить этот чат",
    "Delete", "Delete thread", "Delete chat", "Delete conversation",
    "Slet", "Slet tråd", "Löschen", "Supprimer", "Eliminar", "Elimina",
    "Excluir", "Verwijderen", "Ta bort", "Radera", "Slett", "Poista",
    "Usuń", "Smazat", "Törlés", "Sil", "Видалити", "删除", "刪除", "削除", "삭제",
    "Chat löschen", "Supprimer la conversation", "Eliminar chat", "Eliminar conversación",
    "Borrar", "Borrar chat", "Elimina chat", "Excluir conversa", "Eliminar conversa",
    "Șterge", "Διαγραφή", "حذف", "حذف المحادثة", "حذف گفتگو", "מחיקה", "מחיקת הצ'אט",
    "मिटाएं", "मिटाएँ", "हटाएं", "चैट मिटाएं", "মুছুন", "মুছে ফেলুন", "حذف کریں",
    "हटवा", "डिलीट करा", "કાઢી નાખો", "ਮਿਟਾਓ", "நீக்கு", "తొలగించు", "తొలగించండి",
    "ಅಳಿಸಿ", "ഇല്ലാതാക്കുക", "Hapus", "Hapus chat", "Padam", "Xóa", "Xoá", "ลบ",
    "I-delete", "Tanggalin", "Futa", "删除对话", "刪除對話", "チャットを削除", "채팅 삭제"
  ],
  moreLabels: [
    "Показать ещё", "Показать еще", "Загрузить ещё", "Загрузить еще",
    "Show more", "Load more", "See more", "Vis flere", "Vis mere", "Indlæs flere",
    "Mehr anzeigen", "Mehr laden", "Weitere anzeigen", "Afficher plus", "Voir plus", "Charger plus",
    "Mostrar más", "Ver más", "Cargar más", "Mostra altro", "Carica altro", "Mostra di più",
    "Mostrar mais", "Ver mais", "Carregar mais", "Meer tonen", "Meer weergeven", "Meer laden",
    "Visa fler", "Visa mer", "Läs in fler", "Vis mer", "Last inn flere", "Näytä lisää", "Lataa lisää",
    "Pokaż więcej", "Wczytaj więcej", "Zobrazit další", "Načíst další", "Továbbiak", "Továbbiak betöltése",
    "Daha fazla göster", "Daha fazla yükle", "Показати ще", "Завантажити ще",
    "Afișează mai multe", "Încarcă mai multe", "Εμφάνιση περισσότερων", "Φόρτωση περισσότερων",
    "عرض المزيد", "إظهار المزيد", "تحميل المزيد", "نمایش بیشتر", "بارگیری موارد بیشتر",
    "הצגת עוד", "הצגת פריטים נוספים", "טעינת פריטים נוספים",
    "और दिखाएं", "और दिखाएँ", "और देखें", "और लोड करें", "আরও দেখুন", "আরও দেখান", "আরও লোড করুন",
    "مزید دکھائیں", "مزید دیکھیں", "مزید لوڈ کریں", "आणखी दाखवा", "अधिक पहा", "વધુ બતાવો", "વધુ જુઓ",
    "ਹੋਰ ਦਿਖਾਓ", "ਹੋਰ ਦੇਖੋ", "மேலும் காட்டு", "மேலும் காண்க", "మరిన్ని చూపించు", "మరిన్ని చూడండి",
    "ಇನ್ನಷ್ಟು ತೋರಿಸಿ", "ಇನ್ನಷ್ಟು ನೋಡಿ", "കൂടുതൽ കാണിക്കുക", "കൂടുതൽ കാണുക",
    "Tampilkan lainnya", "Tampilkan lebih banyak", "Lihat lainnya", "Muat lainnya", "Muat lebih banyak",
    "Tunjukkan lagi", "Lihat lagi", "Muatkan lagi", "Xem thêm", "Hiển thị thêm", "Tải thêm",
    "แสดงเพิ่มเติม", "ดูเพิ่มเติม", "โหลดเพิ่มเติม", "Magpakita pa", "Tumingin pa", "Mag-load pa",
    "Onyesha zaidi", "Pakia zaidi", "显示更多", "查看更多", "加载更多", "顯示更多", "查看更多內容",
    "載入更多", "もっと見る", "さらに表示", "さらに読み込む", "더보기", "더 보기", "더 불러오기"
  ]
});
void 0;
