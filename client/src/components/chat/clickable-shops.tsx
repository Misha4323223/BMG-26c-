import React from 'react';
import { openVkContactByLink, findVkLinkForShopLine, VkContactOpenerCallbacks } from '@/lib/vk-contact-opener';

interface ClickableShopsProps {
  content: string;
  messageId: string;
  chatType: string;
  currentUserId?: string;
  callbacks: VkContactOpenerCallbacks;
}

interface ShopInfo {
  fullText: string;
  shopName: string;
  startIndex: number;
  endIndex: number;
  membersCount?: number;
  description?: string;
}

export function ClickableShops({ 
  content, 
  messageId, 
  chatType, 
  currentUserId,
  callbacks 
}: ClickableShopsProps) {

  // Упрощенный подход: ищем любые строки с bullet points и числами в скобках
  const findShopsInText = (text: string): ShopInfo[] => {
    const shops: ShopInfo[] = [];
    const lines = text.split('\n');
    
    lines.forEach((line, lineIndex) => {
      
      // Паттерн 1: Ищем строки с bullet points и числами в скобках в конце
      const bulletMatchWithNumbers = line.match(/^[\s]*[•\-*●]\s*(.+?)\s*\((\d+)\)\s*$/);
      
      if (bulletMatchWithNumbers) {
        const shopNameRaw = bulletMatchWithNumbers[1]?.trim();
        const membersCount = bulletMatchWithNumbers[2] ? parseInt(bulletMatchWithNumbers[2], 10) : undefined;
        
        if (shopNameRaw && shopNameRaw.length > 0) {
          // Очищаем название магазина от кавычек и лишних символов
          let shopName = shopNameRaw.replace(/`/g, ''); // Убираем обратные кавычки
          
          // Извлекаем основное название (до / или emoji)
          const mainNameMatch = shopName.match(/^([^/🔥⭐💎🏆🎯💪🌟✨🚀💫⚡]+)/);
          if (mainNameMatch) {
            shopName = mainNameMatch[1].trim();
          }
          
          // Извлекаем описание после / или emoji
          const descriptionMatch = shopNameRaw.match(/(?:[/🔥⭐💎🏆🎯💪🌟✨🚀💫⚡])\s*(.+)$/);
          const description = descriptionMatch ? descriptionMatch[1].replace(/`/g, '').trim() : undefined;
          
          
          // Вычисляем позицию в общем тексте
          const textBeforeThisLine = lines.slice(0, lineIndex).join('\n');
          const startIndex = textBeforeThisLine.length + (lineIndex > 0 ? 1 : 0);
          const endIndex = startIndex + line.length;
          
          shops.push({
            fullText: line.trim(),
            shopName,
            startIndex,
            endIndex,
            membersCount,
            description
          });
          return;
        }
      }
      
      // Паттерн 2: Ищем строки с bullet points БЕЗ чисел в скобках
      const bulletMatchGeneral = line.match(/^[\s]*[•\-*●]\s*(.+?)\s*-\s*(.+)$/);
      
      if (bulletMatchGeneral) {
        const shopNameRaw = bulletMatchGeneral[1]?.trim();
        const description = bulletMatchGeneral[2]?.trim();
        
        if (shopNameRaw && shopNameRaw.length > 0) {
          // Очищаем название магазина от кавычек
          let shopName = shopNameRaw.replace(/`/g, ''); // Убираем обратные кавычки
          
          // Извлекаем основное название (до / или emoji)
          const mainNameMatch = shopName.match(/^([^/🔥⭐💎🏆🎯💪🌟✨🚀💫⚡]+)/);
          if (mainNameMatch) {
            shopName = mainNameMatch[1].trim();
          }
          
          
          // Вычисляем позицию в общем тексте
          const textBeforeThisLine = lines.slice(0, lineIndex).join('\n');
          const startIndex = textBeforeThisLine.length + (lineIndex > 0 ? 1 : 0);
          const endIndex = startIndex + line.length;
          
          shops.push({
            fullText: line.trim(),
            shopName,
            startIndex,
            endIndex,
            membersCount: undefined,
            description
          });
        }
      }
    });
    
    return shops;
  };

  const handleShopClick = async (shopInfo: ShopInfo) => {
    console.log('🏪 Click on shop!', { shopInfo, currentUserId });
    
    if (!currentUserId) {
      callbacks.onShowToast(
        "Ошибка",
        "Необходимо войти в систему",
        "destructive"
      );
      return;
    }

    // Находим VK ссылку, связанную с этим конкретным магазином
    const vkLink = findVkLinkForShopLine(content, shopInfo.startIndex, shopInfo.endIndex);
    
    if (!vkLink) {
      callbacks.onShowToast(
        "❌ VK ссылка не найдена",
        `Для магазина "${shopInfo.shopName}" не найдена соответствующая VK ссылка`,
        "destructive"
      );
      return;
    }
    
    console.log('🔗 Using VK link for shop:', { shopName: shopInfo.shopName, vkLink });

    // Подготавливаем сообщение для магазина
    const initialMessage = `Здравствуйте! Интересует сотрудничество с магазином "${shopInfo.shopName}". 
${shopInfo.membersCount ? `Заметили, что у вас ${shopInfo.membersCount.toLocaleString()} подписчиков` : ''}. 
Хотели бы обсудить возможности совместной работы.`;

    // Открываем контакт через shared helper
    await openVkContactByLink(
      vkLink,
      callbacks,
      initialMessage,
      shopInfo.shopName,
      currentUserId
    );
  };

  const parseShops = (text: string): ShopInfo[] => {
    return findShopsInText(text);
  };

  const renderContentWithClickableShops = () => {
    const shops = parseShops(content);
    
    if (shops.length === 0) {
      // Нет магазинов - рендерим обычный текст с переносами строк
      return (
        <div className="text-xs">
          {content.split('\n').map((line, index) => (
            <div key={index}>{line || '\u00A0'}</div>
          ))}
        </div>
      );
    }

    const elements: JSX.Element[] = [];
    let lastIndex = 0;

    shops.forEach((shop, index) => {
      // Добавляем текст до магазина с правильными переносами строк
      if (shop.startIndex > lastIndex) {
        const textBefore = content.slice(lastIndex, shop.startIndex);
        if (textBefore.trim()) {
          elements.push(
            <div key={`text-${index}`} className="text-xs">
              {textBefore.split('\n').map((line, lineIndex) => (
                <div key={lineIndex}>{line || '\u00A0'}</div>
              ))}
            </div>
          );
        }
      }

      // Добавляем кликабельный магазин
      elements.push(
        <div
          key={`shop-${index}`}
          className="clickable-shop cursor-pointer bg-orange-500/20 hover:bg-orange-500/40 border border-orange-400/50 hover:border-orange-400 rounded-lg px-3 py-2 my-1 transition-all duration-200 transform hover:-translate-y-0.5 hover:shadow-lg inline-block w-full"
          onClick={() => handleShopClick(shop)}
          title={`Нажмите, чтобы написать магазину "${shop.shopName}"`}
          data-testid={`clickable-shop-${index}`}
          style={{ 
            boxShadow: '0 0 10px rgba(249, 115, 22, 0.2)',
            border: '1px solid rgba(249, 115, 22, 0.5)'
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <span className="font-medium text-orange-200 text-xs block">
                🏪 {shop.shopName}
              </span>
              {shop.description && (
                <span className="text-orange-300/80 text-[10px] block mt-0.5">
                  {shop.description}
                </span>
              )}
              {shop.membersCount ? (
                <span className="text-orange-400/70 text-[10px] block mt-0.5">
                  👥 {shop.membersCount.toLocaleString()} подписчиков
                </span>
              ) : (
                <span className="text-orange-400/70 text-[10px] block mt-0.5">
                  🔗 Магазин одежды
                </span>
              )}
            </div>
            <span className="text-[10px] text-orange-400 opacity-70 ml-2 flex-shrink-0">
              💬 написать
            </span>
          </div>
        </div>
      );

      lastIndex = shop.endIndex;
    });

    // Добавляем оставшийся текст после последнего магазина с переносами строк
    if (lastIndex < content.length) {
      const textAfter = content.slice(lastIndex);
      if (textAfter.trim()) {
        elements.push(
          <div key="text-end" className="text-xs">
            {textAfter.split('\n').map((line, lineIndex) => (
              <div key={lineIndex}>{line || '\u00A0'}</div>
            ))}
          </div>
        );
      }
    }

    return <div className="space-y-1">{elements}</div>;
  };

  return renderContentWithClickableShops();
}