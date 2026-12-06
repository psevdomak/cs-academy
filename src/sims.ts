interface Simulation {
  title: string
  parameter: string
  values: number[]
  initial: number
  unit?: string
  limit: number
  model: string
  frame: (step: number, value: number) => Frame
}
interface Frame { nodes: string[]; active: number; text: string }
const frame = (nodes: string[], active: number, text: string): Frame => ({nodes,active,text})
export const simulations: Record<string, Simulation> = {
  scheduler:{
    title:'Планировщик CPU', parameter:'Логические CPU', values:[1,2,4,8], initial:8, limit:5,
    model:'100 runnable-потоков, round-robin и одинаковый квант. В модели нет I/O, приоритетов и асимметрии SMT.',
    frame:(step,cpus)=>{
      const first=step*cpus+1
      return frame(Array.from({length:cpus},(_,i)=>'CPU '+(i+1)+' · T'+(first+i)),step%cpus,
        'Квант '+(step+1)+'. Выполняются '+cpus+' потоков T'+first+'–T'+(first+cpus-1)+', ожидают '+(100-cpus)+'. Смен контекста после первоначального запуска: '+step*cpus+'. Каждая смена сохраняет и восстанавливает состояние.')
    },
  },
  paging:{
    title:'Виртуальные адреса и page fault', parameter:'Размер страницы', values:[1024,2048,4096,8192], initial:4096, unit:' Б', limit:4,
    model:'Одно обращение и фиксированный кадр 12. Права доступа, многоуровневые таблицы и замещение опущены.',
    frame:(step,size)=>{
      const address=9300, page=Math.floor(address/size), offset=address%size
      return frame([String(address),'VPN '+page+' · D '+offset,'Кадр 12',String(12*size+offset)],Math.min(3,step),
        ['CPU обращается к виртуальному адресу 9300.','MMU разбивает адрес на VPN '+page+' и смещение '+offset+'.','В модели запись пока отсутствует. Page fault передаёт управление ядру, которое подготавливает кадр.','Чтение повторяется. Физический адрес равен 12 × '+size+' + '+offset+' = '+(12*size+offset)+'.','Следующее обращение находит трансляцию в TLB.'][step])
    },
  },
  heap:{
    title:'Стек, куча и достижимость', parameter:'Сильных глобальных ссылок', values:[0,1,2], initial:0, limit:4,
    model:'Tracing GC в одной фазе. Конкретное размещение объектов и момент запуска сборки зависят от движка.',
    frame:(step,refs)=>frame(['Root','Frame save()','Объект A','Объект B'],Math.min(step,3),[
      'Root удерживает активный frame функции.',
      'Frame хранит указатель на A. A указывает на B, B — на A.',
      'Функция вернулась. Глобальный root хранит '+refs+' ссылок на A.',
      refs?'Mark: root → A → B. Оба объекта живы.':'Mark: пути от root к A и B больше нет.',
      refs?'Sweep сохраняет A и B, хотя frame завершился.':'Sweep может освободить A и B, несмотря на цикл.',
    ][step]),
  },
  tcp:{
    title:'TCP handshake и потеря сегмента', parameter:'Потерянный сегмент (0 — без потерь)', values:[0,1,2,3], initial:2, limit:7,
    model:'Три сегмента по 100 байт, окно получателя 300 Б. Упрощённое подтверждение и повтор по таймеру; в реальности есть SACK и алгоритмы congestion control.',
    frame:(step,loss)=>{
      const expected=step<4?1001:step<7 && loss && step-3>=loss?1001+(loss-1)*100:1001+Math.min(3,step-3)*100
      const msg=['SYN: ISN клиента 1000. SYN занимает один sequence number.','SYN-ACK: сервер подтверждает 1001 и передаёт свой ISN 7000.','ACK 7001: handshake завершён.','Окно разрешает отправить три сегмента. Первый sequence number данных: 1001.'][step]
      return frame(['SYN','SYN-ACK','ACK','Окно 300 Б','Сегмент 1','Сегмент 2','Сегмент 3','Повтор / ACK'],step,msg??(step===7
        ? (loss?'Таймер вызвал retransmission сегмента '+loss+'. Пробел закрыт, ACK 1301.':'Все данные подтверждены, ACK 1301.')
        : ('Сегмент '+(step-3)+(loss===step-3?' потерян. Получатель пока не подтверждает новые байты.':'. Получатель отправляет cumulative ACK '+expected+'.'))))
    },
  },
  nat:{
    title:'PAT и входящий port forwarding', parameter:'Правило forwarding (0 — нет, 1 — есть)', values:[0,1], initial:1, limit:4,
    model:'Один граничный NAT и статическое правило. Фильтрация firewall, CGNAT и истечение сопоставлений здесь не эмулируются.',
    frame:(step,rule)=>frame(['192.168.1.10:52000','203.0.113.4:41001','198.51.100.8:443','Входящий :8443'],Math.min(step,3),[
      'Клиент открывает соединение с сервером.',
      'PAT меняет адрес источника на 203.0.113.4 и порт на 41001.',
      'В ответе NAT ищет внешний порт 41001 в таблице и возвращает пакет клиенту.',
      'Входящее соединение на :8443 не соответствует предыдущему исходящему сопоставлению.',
      rule?'Статическое правило перенаправляет :8443 → 192.168.1.10:443.':'Без правила или состояния шлюз не выбирает внутренний endpoint.',
    ][step]),
  },
  window:{
    title:'TCP: окно и объём данных в полёте', parameter:'Окно приёмника', values:[1,2,4,8], initial:4, unit:' сегм.', limit:4,
    model:'Один шаг равен RTT. Каждый успешно доставленный сегмент подтверждается к следующему шагу. Условное окно congestion control увеличивается на один сегмент за RTT; реальный рост зависит от алгоритма.',
    frame:(step,receiveWindow)=>{
      const congestionWindow=step+1
      const sent=Math.min(receiveWindow,congestionWindow)
      const acknowledged=Array.from({length:step},(_,i)=>Math.min(receiveWindow,i+1)).reduce((sum,value)=>sum+value,0)
      return frame(['Окно приёмника: '+receiveWindow,'Окно перегрузки: '+congestionWindow,'В полёте: '+sent,'Подтверждено: '+acknowledged],
        receiveWindow<=congestionWindow?0:1,'Отправитель ограничен меньшим окном и передаёт '+sent+' сегм. в этом раунде. После ACK освобождается место в окне. При малом окне большой RTT снижает доступную пропускную способность.')
    },
  },
  tls:{
    title:'TLS 1.3: от Hello до AEAD', parameter:'Валидность сертификата (0 — нет, 1 — да)', values:[0,1], initial:1, limit:5,
    model:'Полный обмен TLS 1.3 без PSK, 0-RTT и mTLS. Симуляция показывает роли, криптографические операции не выполняются.',
    frame:(step,trust)=>frame(['ClientHello','ServerHello','ECDHE / HKDF','CertificateVerify','Finished','AEAD'],Math.min(step,trust?5:3),[
      'Клиент передаёт параметры, SNI и свою публичную долю.',
      'Сервер выбирает параметры и передаёт свою публичную долю.',
      'Каждая сторона вычисляет общий секрет ECDHE и ключи handshake через HKDF.',
      trust?'Клиент проверяет цепочку, имя и подпись контекста handshake.':'Проверка цепочки или имени не проходит. Обмен прерывается.',
      trust?'Finished подтверждает целостность transcript и владение ключами handshake.':'Нет доверенного Finished для этого соединения.',
      trust?'Трафик приложения защищается направленными симметричными AEAD-ключами.':'Приложение не передаёт данные по отвергнутому TLS-соединению.',
    ][step]),
  },
  search:{
    title:'Бинарный поиск', parameter:'Искомое число', values:[2,5,12,17,25,30], initial:17, limit:4,
    model:'Отсортированный массив, один элемент за сравнение. Для неотсортированных данных отсечение половины некорректно.',
    frame:(step,target)=>{
      const nums=[2,5,8,11,14,17,20,25,29]
      let low=0, high=nums.length-1, active=0, message=''
      for(let i=0;i<=step;i++){
        if(low>high) {active=-1;message='Интервал пуст. Значение отсутствует.';break}
        active=Math.floor((low+high)/2)
        const found=nums[active]
        message='Интервал ['+low+', '+high+']. Середина '+found+'. '
        if(found===target){message+='Число найдено на позиции '+active+'.';break}
        if(found<target){low=active+1;message+='Отбрасываем левую часть вместе с серединой.'}
        else {high=active-1;message+='Отбрасываем правую часть вместе с серединой.'}
      }
      return frame(nums.map(String),active,message)
    },
  },
  index:{
    title:'B+tree и диапазонный запрос', parameter:'Доля выбираемых строк', values:[1,5,25,80], initial:5, unit:'%', limit:4,
    model:'Небольшое дерево с последовательными листьями. Оценка страниц условная; PostgreSQL учитывает статистику, кеш и размещение данных.',
    frame:(step,ratio)=>{
      const pages=Math.ceil(ratio*1.6)+3
      return frame(['Корень','Внутренний узел','Первый лист','Следующий лист','Heap'],step,[
        'Planner сравнивает seq scan на 100 страниц и учебную оценку индекса.',
        'B+tree спускается через разделители к началу диапазона.',
        'Ключи диапазона читаются в листе.',
        'Листья обходятся по порядку. Более широкий диапазон затрагивает больше страниц.',
        'Оценка: '+pages+' страниц для индексного плана. В модели выгоднее '+(pages<100?'индексный доступ.':'последовательное чтение.'),
      ][step])
    },
  },
  cache:{
    title:'Cache lines и locality', parameter:'Шаг доступа (элементов)', values:[1,2,4,8,16], initial:1, limit:7,
    model:'Строка 64 Б, элемент 8 Б, кеш без вытеснения. Аппаратный prefetch и задержки не моделируются.',
    frame:(step,stride)=>{
      const positions=Array.from({length:step+1},(_,i)=>Math.floor(i*stride/8))
      const misses=new Set(positions).size
      return frame(positions.map((line,i)=>i*stride+' → L'+line),step,'Читаем индекс '+step*stride+', строка '+positions.at(-1)+'. Промахов '+misses+', попаданий '+(positions.length-misses)+'.')
    },
  },
  locks:{
    title:'Mutex и конкуренция', parameter:'Потоков', values:[1,2,4,8], initial:4, limit:5,
    model:'Одна блокировка, FIFO, одна критическая секция за шаг. Планировщик OS и стоимость сна опущены.',
    frame:(step,n)=>frame(Array.from({length:n},(_,i)=>'T'+(i+1)),step%n,'T'+(step%n+1)+' держит mutex. Остальные '+(n-1)+' ждут. После освобождения прогресс продолжит следующий поток очереди.'),
  },
  mvcc:{
    title:'MVCC и видимость версий', parameter:'Изоляция (0 — RC, 1 — RR)', values:[0,1], initial:1, limit:4,
    model:'Модель PostgreSQL с одной строкой. Показаны committed версии, без очистки и блокировок.',
    frame:(step,rr)=>frame(['Цена 100','Открыт snapshot','Цена 120','Commit B','Чтение A'],step,[
      'Версия 100 подтверждена.',
      'A начинает транзакцию и впервые читает 100.',
      'B создаёт новую версию 120. Другие транзакции ещё её не видят.',
      'B фиксируется. Обе версии пока могут одновременно существовать.',
      rr?'Repeatable Read сохраняет снимок A; чтение 100.':'Read Committed создаёт свежий snapshot для оператора; чтение 120.',
    ][step]),
  },
  raft:{
    title:'Raft: большинство и partition', parameter:'Доступных реплик из 5', values:[1,2,3,4,5], initial:3, limit:4,
    model:'Лидер уже избран и доступен. Текущий term; исключены выборы, конфликт журналов и снапшоты.',
    frame:(step,n)=>frame(['Лидер','AppendEntries','ACK','Majority','Commit'],step,[
      'Клиент отправляет команду лидеру.',
      'Лидер добавляет запись текущего терма.',
      'Доступны '+n+' узлов с учётом лидера.',
      n>=3?'Достигнуто большинство 3 из 5.':'Меньшинство не может подтвердить запись.',
      n>=3?'Лидер фиксирует запись и отвечает клиенту.':'Клиент ждёт или получит timeout. Запись не подтверждена.',
    ][step]),
  },
  queue:{
    title:'Очередь и backpressure', parameter:'Новых задач за такт', values:[1,2,4,6], initial:4, limit:6,
    model:'Очередь 8, сервис завершает 2 задачи за такт. Новые задачи сверх ёмкости получают отказ.',
    frame:(step,rate)=>{
      let queue=0, rejected=0
      for(let i=0;i<=step;i++){
        const total=queue+rate
        rejected+=Math.max(0,total-8)
        queue=Math.max(0,Math.min(8,total)-2)
      }
      return frame(['Принято за такт: до '+rate,'Ожидают: '+queue,'Отклонено всего: '+rejected],queue?1:0,'Такт '+(step+1)+'. При превышении ёмкости производитель получает сигнал снизить интенсивность.')
    },
  },
  latency:{
    title:'Timeout и retries', parameter:'Задержка зависимости', values:[40,100,200,400], initial:200, unit:' мс', limit:4,
    model:'Клиент ждёт 150 мс, до 3 попыток, пауза 50 мс. Сетевой jitter и общий deadline выключены.',
    frame:(step,ms)=>{
      const attempts=ms<=150?1:Math.min(3,step+1)
      const elapsed=attempts*Math.min(ms,150)+(attempts-1)*50
      return frame(['Попытка 1','Попытка 2','Попытка 3'],attempts-1,'Попыток: '+attempts+', расчётное время: '+elapsed+' мс. '+(ms<=150?'Ответ получен в пределах timeout.':'Зависимость переживает timeout. Повторы добавляют нагрузку и могут дублировать эффект.'))
    },
  },
  slo:{
    title:'SLO и error budget', parameter:'Ошибок на 10 000 запросов', values:[1,5,10,20,50], initial:10, limit:6,
    model:'SLO 99,9%, каждый шаг добавляет 10 000 запросов. Полное окно — 70 000 запросов, бюджет 70 ошибок.',
    frame:(step,errors)=>{
      const used=(step+1)*errors
      return frame(['SLO 99,9%','Ошибок '+used,'Бюджет '+(70-used)],2,'Израсходовано '+Math.round(used/70*100)+'% бюджета. Burn rate '+(errors/10).toFixed(1)+'×. '+(used>70?'Цель в этом окне недостижима.':'Тренд зависит от следующего интервала.'))
    },
  },
}
