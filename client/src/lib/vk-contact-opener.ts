import { apiRequest } from '@/lib/queryClient';

export interface VkContactOpenerCallbacks {
  onOpenModal: (vkUserId: number, messageText?: string) => void;
  onShowToast: (title: string, description: string, variant?: 'default' | 'destructive') => void;
}

/**
 * Shared helper для открытия VK контакта по ссылке
 * Переиспользует логику из существующей системы "Отправить КП"
 */
export async function openVkContactByLink(
  vkLink: string,
  callbacks: VkContactOpenerCallbacks,
  initialMessage?: string,
  companyName?: string,
  currentUserId?: string
) {
  try {
    console.log('🔗 Opening VK contact by link:', { vkLink, companyName });

    // Извлекаем идентификатор из VK ссылки
    const vkIdMatch = vkLink.match(/vk\.com\/([a-zA-Z0-9_]+)/);
    
    if (!vkIdMatch) {
      callbacks.onShowToast(
        "❌ Ошибка парсинга VK ссылки",
        "Не удалось извлечь ID из VK ссылки",
        "destructive"
      );
      return;
    }

    // Очищаем screen name от лишних символов, но сохраняем подчеркивания
    const vkIdentifier = vkIdMatch[1].replace(/[^\w_]/g, '');
    
    // Подготавливаем текст сообщения
    const messageText = initialMessage || 
      (companyName ? `Здравствуйте! Интересует сотрудничество с ${companyName}.` : 'Здравствуйте!');

    // Проверяем, является ли это числовым ID (например, id12345)
    const numericIdMatch = vkIdentifier.match(/^id(\d+)$/);
    
    if (numericIdMatch) {
      // Это числовой VK ID - открываем модальное окно сразу
      const vkUserId = parseInt(numericIdMatch[1], 10);
      
      callbacks.onOpenModal(vkUserId, messageText);
      
      callbacks.onShowToast(
        "💬 Открытие контакта",
        `Контакт ${companyName || 'VK ID: ' + vkUserId} готов для общения`,
      );
    } else {
      // Это screen name (например, durov) - резолвим через VK API
      console.log('🔍 Resolving VK screen name:', vkIdentifier);
      
      callbacks.onShowToast(
        "🔍 Поиск контакта",
        `Поиск контакта @${vkIdentifier}...`,
      );
      
      // Вызываем API для резолвинга screen name
      const response = await apiRequest('/api/vk/resolve', {
        method: 'POST',
        body: JSON.stringify({ 
          screenName: vkIdentifier, 
          userId: currentUserId 
        })
      });

      const result = await response.json() as { 
        ok: boolean; 
        id: number; 
        type: string; 
        screenName: string; 
        message?: string 
      };

      console.log('✅ VK resolve result:', result);
      
      if (result.ok && (result.type === 'user' || result.type === 'group' || result.type === 'page')) {
        // Успешно резолвили VK объект - открываем модальное окно
        const vkUserId = result.id;
        
        callbacks.onOpenModal(vkUserId, messageText);
        
        const objectTypeText = result.type === 'user' ? 'пользователь' : 
                              result.type === 'group' ? 'группа' : 'страница';
        callbacks.onShowToast(
          "✅ Контакт найден",
          `@${vkIdentifier} → ${objectTypeText} ID: ${vkUserId}. Готов к общению!`,
        );
        
      } else {
        // Не удалось найти контакт
        callbacks.onShowToast(
          "❌ Контакт не найден",
          `@${vkIdentifier} не найден в VK. Проверьте правильность ссылки.`,
          "destructive"
        );
      }
    }
    
  } catch (error) {
    console.error('❌ Error opening VK contact:', error);
    
    callbacks.onShowToast(
      "❌ Ошибка открытия контакта",
      "Не удалось открыть контакт. Проверьте подключение к интернету.",
      "destructive"
    );
  }
}

/**
 * Извлекает все VK ссылки из текста сообщения
 * Поддерживает как полные ссылки, так и bare ссылки без схемы
 */
export function extractVkLinksFromText(text: string): string[] {
  // Паттерн для полных ссылок и bare ссылок
  const vkPattern = /(?:https?:\/\/)?vk\.com\/[a-zA-Z0-9_]+(?:\/[a-zA-Z0-9_]*)?/gi;
  const vkMatches = text.match(vkPattern);
  
  if (!vkMatches) return [];
  
  // Возвращаем уникальные ссылки, нормализованные с https://
  const uniqueVkLinks: string[] = [];
  vkMatches.forEach(rawLink => {
    const normalizedLink = rawLink.startsWith('http') ? rawLink : `https://${rawLink}`;
    if (uniqueVkLinks.indexOf(normalizedLink) === -1) {
      uniqueVkLinks.push(normalizedLink);
    }
  });
  
  return uniqueVkLinks.sort((a, b) => b.length - a.length);
}

/**
 * Находит VK ссылку, связанную с конкретной строкой магазина
 * Сначала ищет на той же строке, затем в ближайших строках того же блока
 */
export function findVkLinkForShopLine(content: string, shopLineStart: number, shopLineEnd: number): string | null {
  const lines = content.split('\n');
  const shopLineIndex = content.substring(0, shopLineStart).split('\n').length - 1;
  
  // 1. Ищем VK ссылку на той же строке что и магазин
  const shopLine = lines[shopLineIndex];
  if (shopLine) {
    const linksInShopLine = extractVkLinksFromText(shopLine);
    if (linksInShopLine.length > 0) {
      return linksInShopLine[0];
    }
  }
  
  // 2. Ищем в ближайших строках того же bullet блока (до 3 строк после)
  for (let i = 1; i <= 3; i++) {
    const nextLineIndex = shopLineIndex + i;
    if (nextLineIndex < lines.length) {
      const nextLine = lines[nextLineIndex];
      // Проверяем что это не начало нового bullet item
      if (!nextLine.trim().match(/^[•\-*]\s/)) {
        const linksInNextLine = extractVkLinksFromText(nextLine);
        if (linksInNextLine.length > 0) {
          return linksInNextLine[0];
        }
      } else {
        break; // Достигли следующего bullet item
      }
    }
  }
  
  // 3. Fallback: если в сообщении только одна уникальная VK ссылка, используем её
  const allLinks = extractVkLinksFromText(content);
  if (allLinks.length === 1) {
    return allLinks[0];
  }
  
  return null;
}