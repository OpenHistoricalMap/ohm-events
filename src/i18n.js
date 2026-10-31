export const translations = {
  en: {
    title: "Events",
    no_events: "No events",
    add: "Add event",
    edit: "Edit event",
    save: "Save",
    cancel: "Cancel",
    remove: "Remove event",
    saving: "Saving…",
    go_to_date: "Move the time slider to this date",
    start_of_object: "Start",
    end_of_object: "End",
    replaces: "Replaces: {value}",
    starts_object: "This event started the object (sets its start_date and start_event)",
    ends_object: "This event ended the object (sets its end_date and end_event)",
    fields: {
      event: "Type",
      name: "Name",
      start_date: "Start date",
      end_date: "End date",
      description: "Description",
      wikidata: "Wikidata",
      source: "Source"
    },
    date_hint: "YYYY, YYYY-MM or YYYY-MM-DD",
    errors: {
      required: "This field is required.",
      invalid: "Use lowercase letters, numbers or _ (e.g. fire).",
      invalid_date: "Use YYYY, YYYY-MM or YYYY-MM-DD.",
      before_start: "End date is before the start date.",
      upload: "Could not save the event: {message}"
    },
    types: {
      founding: "Founding",
      construction: "Construction",
      fire: "Fire",
      flood: "Flood",
      sack: "Sack",
      destruction: "Destruction",
      restoration: "Restoration",
      battle: "Battle",
      other: "Other"
    }
  },
  es: {
    title: "Eventos",
    no_events: "Sin eventos",
    add: "Agregar evento",
    edit: "Editar evento",
    save: "Guardar",
    cancel: "Cancelar",
    remove: "Quitar evento",
    saving: "Guardando…",
    go_to_date: "Mover el control de tiempo a esta fecha",
    start_of_object: "Inicio",
    end_of_object: "Fin",
    replaces: "Reemplaza: {value}",
    starts_object: "Este evento creó el objeto (cambia su start_date y start_event)",
    ends_object: "Este evento terminó el objeto (cambia su end_date y end_event)",
    fields: {
      event: "Tipo",
      name: "Nombre",
      start_date: "Fecha de inicio",
      end_date: "Fecha de fin",
      description: "Descripción",
      wikidata: "Wikidata",
      source: "Fuente"
    },
    date_hint: "AAAA, AAAA-MM o AAAA-MM-DD",
    errors: {
      required: "Este campo es obligatorio.",
      invalid: "Usa minúsculas, números o _ (ej. fire).",
      invalid_date: "Usa AAAA, AAAA-MM o AAAA-MM-DD.",
      before_start: "La fecha de fin es anterior a la de inicio.",
      upload: "No se pudo guardar el evento: {message}"
    },
    types: {
      founding: "Fundación",
      construction: "Construcción",
      fire: "Incendio",
      flood: "Inundación",
      sack: "Saqueo",
      destruction: "Destrucción",
      restoration: "Restauración",
      battle: "Batalla",
      other: "Otro"
    }
  }
};

export function translator(locale) {
  const lang = String(locale ?? "en").toLowerCase().split("-")[0];
  const dict = translations[lang] ?? translations.en;
  return function t(key, vars = {}, fallback = key) {
    const lookup = d => key.split(".").reduce((o, k) => o?.[k], d);
    const value = lookup(dict) ?? lookup(translations.en) ?? fallback;
    return value.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? "");
  };
}
