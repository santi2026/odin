export const LOCAL_HOLIDAY_SEED_VERSION=1;

export const officialLocalPeriods=[
  {id:'official-local-madrid-2026-san-isidro',name:'Festivo en Madrid · San Isidro Labrador',start:'2026-05-15',end:'2026-05-15',type:'other'},
  {id:'official-local-barcelona-2026-pascua-granada',name:'Festivo en Barcelona · Pascua Granada',start:'2026-05-25',end:'2026-05-25',type:'other'},
  {id:'official-local-barcelona-2026-merce',name:'Festivo en Barcelona · La Mercè',start:'2026-09-24',end:'2026-09-24',type:'other'},
  {id:'official-local-madrid-2026-almudena',name:'Festivo en Madrid · Nuestra Señora de la Almudena',start:'2026-11-09',end:'2026-11-09',type:'other'},
  {id:'official-local-madrid-2027-san-isidro',name:'Festivo en Madrid · San Isidro Labrador',start:'2027-05-15',end:'2027-05-15',type:'other'},
  {id:'official-local-barcelona-2027-pascua-granada',name:'Festivo en Barcelona · Pascua Granada',start:'2027-05-17',end:'2027-05-17',type:'other'},
  {id:'official-local-barcelona-2027-merce',name:'Festivo en Barcelona · La Mercè',start:'2027-09-24',end:'2027-09-24',type:'other'},
  {id:'official-local-madrid-2027-almudena',name:'Festivo en Madrid · Nuestra Señora de la Almudena',start:'2027-11-09',end:'2027-11-09',type:'other'}
];

export const recurringFixedHolidays={
  spain:[['01-01','Año Nuevo'],['01-06','Epifanía del Señor / Reyes'],['05-01','Fiesta del Trabajo'],['08-15','Asunción de la Virgen'],['10-12','Fiesta Nacional de España'],['11-01','Todos los Santos'],['12-06','Día de la Constitución'],['12-08','Inmaculada Concepción'],['12-25','Navidad']],
  barcelona:[['06-24','San Juan / Sant Joan','Festivo autonómico fijo'],['09-11','Diada Nacional de Cataluña','Festivo autonómico fijo'],['12-26','San Esteban / Sant Esteve','Festivo autonómico fijo']],
  madrid:[['05-02','Fiesta de la Comunidad de Madrid','Festivo autonómico fijo']]
};

export const officialHolidays={
  2026:{
    spain:[['01-01','Año Nuevo'],['01-06','Epifanía del Señor / Reyes'],['04-03','Viernes Santo'],['05-01','Fiesta del Trabajo'],['08-15','Asunción de la Virgen'],['10-12','Fiesta Nacional de España'],['12-08','Inmaculada Concepción'],['12-25','Navidad']],
    barcelona:[['04-06','Lunes de Pascua Florida','Festivo autonómico'],['06-24','San Juan / Sant Joan','Festivo autonómico'],['09-11','Diada Nacional de Cataluña','Festivo autonómico'],['12-26','San Esteban / Sant Esteve','Festivo autonómico']],
    madrid:[['04-02','Jueves Santo','Festivo autonómico'],['05-02','Fiesta de la Comunidad de Madrid','Festivo autonómico'],['11-02','Traslado de Todos los Santos','Festivo autonómico'],['12-07','Traslado del Día de la Constitución','Festivo autonómico']]
  },
  2027:{
    spain:[['01-01','Año Nuevo'],['01-06','Epifanía del Señor / Reyes'],['03-26','Viernes Santo'],['05-01','Fiesta del Trabajo'],['10-12','Fiesta Nacional de España'],['11-01','Todos los Santos'],['12-06','Día de la Constitución'],['12-08','Inmaculada Concepción'],['12-25','Navidad']],
    barcelona:[['03-29','Lunes de Pascua Florida','Festivo autonómico'],['06-24','San Juan / Sant Joan','Festivo autonómico'],['09-11','Diada Nacional de Cataluña','Festivo autonómico']],
    madrid:[['03-19','San José','Festivo autonómico'],['03-25','Jueves Santo','Festivo autonómico'],['08-16','Traslado de la Asunción de la Virgen','Festivo autonómico']]
  }
};

export function officialEventsForYear(year){
  const calendar=officialHolidays[year];
  const events=new Map();
  for(const [layer,items] of Object.entries(recurringFixedHolidays))for(const [monthDay,name,type=layer==='spain'?'Festivo nacional fijo':'Festivo autonómico fijo'] of items)events.set(`${layer}:${monthDay}`,{date:`${year}-${monthDay}`,name,layer,type});
  for(const [layer,items] of Object.entries(calendar||{}))for(const [monthDay,name,type='Festivo nacional'] of items)events.set(`${layer}:${monthDay}`,{date:`${year}-${monthDay}`,name,layer,type});
  return [...events.values()];
}

export function hasVerifiedAnnualCalendar(year){return Object.prototype.hasOwnProperty.call(officialHolidays,year)}

// Keep the stored names and the keys derived from them independent of the display language.
const calendarLabels = {
  'Año Nuevo': ['Cap d’Any', 'New Year’s Day'],
  'Epifanía del Señor / Reyes': ['Reis', 'Epiphany'],
  'Reyes': ['Reis', 'Epiphany'],
  'Fiesta del Trabajo': ['Festa del Treball', 'Labour Day'],
  'Día del Trabajo': ['Dia del Treball', 'Labour Day'],
  'Asunción de la Virgen': ['Assumpció de la Mare de Déu', 'Assumption of Mary'],
  'Asunción': ['Assumpció', 'Assumption'],
  'Fiesta Nacional de España': ['Festa Nacional d’Espanya', 'National Day of Spain'],
  'Fiesta Nacional': ['Festa Nacional', 'National Day'],
  'Todos los Santos': ['Tots Sants', 'All Saints’ Day'],
  'Día de la Constitución': ['Dia de la Constitució', 'Constitution Day'],
  'Constitución': ['Constitució', 'Constitution Day'],
  'Inmaculada Concepción': ['Immaculada Concepció', 'Immaculate Conception'],
  'Inmaculada': ['Immaculada', 'Immaculate Conception'],
  'Navidad': ['Nadal', 'Christmas Day'],
  'San Juan / Sant Joan': ['Sant Joan', 'St John’s Day'],
  'San Esteban / Sant Esteve': ['Sant Esteve', 'St Stephen’s Day'],
  'Diada Nacional de Cataluña': ['Diada Nacional de Catalunya', 'National Day of Catalonia'],
  'Fiesta de la Comunidad de Madrid': ['Festa de la Comunitat de Madrid', 'Community of Madrid Day'],
  'Jueves Santo': ['Dijous Sant', 'Maundy Thursday'],
  'Viernes Santo': ['Divendres Sant', 'Good Friday'],
  'Lunes de Pascua Florida': ['Dilluns de Pasqua Florida', 'Easter Monday'],
  'Traslado de Todos los Santos': ['Trasllat de Tots Sants', 'All Saints’ Day (observed)'],
  'Traslado del Día de la Constitución': ['Trasllat del Dia de la Constitució', 'Constitution Day (observed)'],
  'Traslado de la Asunción de la Virgen': ['Trasllat de l’Assumpció de la Mare de Déu', 'Assumption of Mary (observed)'],
  'San José': ['Sant Josep', 'St Joseph’s Day'],
  'Cambio al horario de verano': ['Canvi a l’horari d’estiu', 'Clocks go forward'],
  'Cambio al horario de invierno': ['Canvi a l’horari d’hivern', 'Clocks go back'],
  'Cambio de hora': ['Canvi d’hora', 'Clock change'],
  'España': ['Espanya', 'Spain'],
  'Barcelona / Cataluña': ['Barcelona / Catalunya', 'Barcelona / Catalonia'],
  'Otros': ['Altres', 'Other'],
  'Calendario': ['Calendari', 'Calendar'],
  'Cumpleaños': ['Aniversaris de naixement', 'Birthdays'],
  'Santos': ['Sants', 'Name days'],
  'Aniversarios': ['Aniversaris', 'Anniversaries'],
  'Recordatorios': ['Recordatoris', 'Reminders'],
  'Festivo autonómico': ['Festiu autonòmic', 'Regional public holiday'],
  'Festivo autonómico fijo': ['Festiu autonòmic fix', 'Fixed regional public holiday'],
  'Festivo nacional': ['Festiu nacional', 'National public holiday'],
  'Festivo nacional fijo': ['Festiu nacional fix', 'Fixed national public holiday'],
  'Festivo municipal / Otros': ['Festiu municipal / Altres', 'Local public holiday / Other'],
  'Festivo en Madrid · San Isidro Labrador': ['Festiu a Madrid · San Isidro Labrador', 'Public holiday in Madrid · San Isidro Labrador'],
  'Festivo en Barcelona · Pascua Granada': ['Festiu a Barcelona · Pasqua Granada', 'Public holiday in Barcelona · Whit Monday'],
  'Festivo en Barcelona · La Mercè': ['Festiu a Barcelona · La Mercè', 'Public holiday in Barcelona · La Mercè'],
  'Festivo en Madrid · Nuestra Señora de la Almudena': ['Festiu a Madrid · Mare de Déu de l’Almudena', 'Public holiday in Madrid · Our Lady of the Almudena'],
};

export function calendarLabel(text, language) {
  const index = language === 'ca' ? 0 : language === 'en' ? 1 : -1;
  return (Object.hasOwn(calendarLabels, text) ? calendarLabels[text][index] : undefined) ?? text;
}

export function calendarPeriodName(item, language) {
  return officialLocalPeriods.some(period => period.id === item.id && period.name === item.name)
    ? calendarLabel(item.name, language)
    : item.name;
}
