export interface ConsentLabels {
  title:string; description:string; settings:string; accept:string; save:string; policy:string; close:string;
  /** @deprecated Former required-only action. */ reject?:string|undefined;
}
export interface TourLabels { back:string; next:string; finish:string; skip:string; close:string; progress:string }
export const consentLabels:Readonly<ConsentLabels>=Object.freeze({
  title:'Использование cookie',description:'Выберите, какие дополнительные cookie можно использовать.',
  settings:'Настроить',accept:'Принять все',save:'Сохранить выбор',policy:'Политика cookie',close:'Закрыть',
});
export const tourLabels:Readonly<TourLabels>=Object.freeze({
  back:'Назад',next:'Далее',finish:'Готово',skip:'Пропустить',close:'Закрыть',progress:'Прогресс тура',
});
