export const translations = {
  en: {
    title: "Events",
    no_events: "No events",
    add: "Add event",
    edit: "Edit event",
    go_to_date: "Move the time slider to this date",
    start_of_object: "Start",
    end_of_object: "End",
    add_title: "Add event",
    edit_title: "Edit event",
    upload_title: "Upload to OpenHistoricalMap",
    feature_type: "Feature Type",
    preset_name: "Event",
    fields_section: "Fields",
    object_section: "This feature",
    cancel: "Cancel",
    next: "Next",
    back: "Back",
    upload: "Upload",
    saving: "Uploading…",
    remove: "Remove event",
    info_button: "info",
    close: "close",
    join: {
      title: "Add to an existing event",
      loading: "Looking for events nearby…",
      none: "No events nearby",
      id_label: "Event relation ID",
      id_placeholder: "e.g. 123 or relation/123",
      add: "Add"
    },
    starts_object: "This event started the feature",
    ends_object: "This event ended the feature",
    replaces: "Replaces: {value}",
    keeps_date: "Keeps its date {date} and adds this event as the reason.",
    keeps_date_replaces: "Keeps its date {date}. Replaces the reason: {value}",
    uses_event_date: "The feature has no date yet, it takes the date of this event.",
    object_start_default: "Start of the feature",
    object_end_default: "End of the feature",
    commit_info: "The changes you upload will be visible on all maps that use OpenHistoricalMap data.",
    changes: "Changes ({count})",
    change: {
      create: "Created",
      modify: "Modified",
      delete: "Deleted",
      event: "Event"
    },
    fields: {
      name: "Name",
      event: "Event Type",
      start_date: "Start Date",
      end_date: "End Date",
      wikidata: "Wikidata",
      description: "Description",
      source: "Sources",
      changeset_comment: "Changeset Comment"
    },
    placeholders: {
      name: "Name of the event",
      event: "fire, flood, battle, founding…",
      wikidata: "Q12345",
      description: "Short text about the event",
      source: "Description",
      "source:name": "Name",
      "source:url": "https://example.com",
      "source:date": "Date the source was created",
      changeset_comment: "Brief description of your contributions (required)"
    },
    date: {
      month: "Month",
      day: "Day",
      year: "Year",
      era: "Era"
    },
    help: {
      preset: "An event is a relation tagged type=event. This feature is one of its members. Start and End in the list come from the start_event and end_event tags of the feature.",
      name: "Name of the event, saved as name=*. Use the common name, e.g. Great Seattle Fire.",
      event: "Kind of event, saved as event=*. Pick a suggestion or write your own value in lowercase.",
      start_date: "When the event started, saved as start_date=*.",
      end_date: "When the event ended, saved as end_date=*. Leave it empty if it happened on one day or the end is not known.",
      wikidata: "Wikidata item of the event, saved as wikidata=*. Only the Q number, e.g. Q1534445.",
      description: "Short text about the event, saved as description=*.",
      source: "Where this information comes from, saved as source=*, source:name=*, source:url=* and source:date=*.",
      object: "Also change the start_date and start_event, or end_date and end_event, of this feature.",
      changeset_comment: "Describe your change for other mappers. It is saved as comment=* on the changeset.",
      join_id: "Number of an event relation, for example from its page /relation/123. This feature is added as a member."
    },
    info: {
      title: "What is an event?",
      relations: "An event is a relation tagged type=event (for example event=fire) with a name and dates. This feature is one of its members.",
      object: "Start and End come from this feature's own start_event and end_event tags, which explain its start_date and end_date.",
      link: "Event tagging on the wiki"
    },
    errors: {
      required: "This field is required.",
      invalid: "Use lowercase letters, numbers or _ (e.g. fire).",
      invalid_date: "Check the date. The year is required.",
      before_start: "End date is before the start date.",
      not_event: "This relation does not exist or is not an event.",
      upload: "Could not save the event: {message}"
    },
    types: {
      founding: "Founding",
      construction: "Construction",
      fire: "Fire",
      flood: "Flood",
      battle: "Battle",
      sack: "Sack",
      destruction: "Destruction",
      restoration: "Restoration",
      other: "Other"
    }
  },
  es: {
    title: "Eventos",
    no_events: "Sin eventos",
    add: "Agregar evento",
    edit: "Editar evento",
    go_to_date: "Mover el control de tiempo a esta fecha",
    start_of_object: "Inicio",
    end_of_object: "Fin",
    add_title: "Agregar evento",
    edit_title: "Editar evento",
    upload_title: "Subir a OpenHistoricalMap",
    feature_type: "Tipo de elemento",
    preset_name: "Evento",
    fields_section: "Campos",
    object_section: "Este elemento",
    cancel: "Cancelar",
    next: "Siguiente",
    back: "Volver",
    upload: "Subir",
    saving: "Subiendo…",
    remove: "Quitar evento",
    info_button: "información",
    close: "cerrar",
    join: {
      title: "Agregar a un evento existente",
      loading: "Buscando eventos cercanos…",
      none: "No hay eventos cerca",
      id_label: "ID de la relación del evento",
      id_placeholder: "ej. 123 o relation/123",
      add: "Agregar"
    },
    starts_object: "Este evento creó el elemento",
    ends_object: "Este evento terminó el elemento",
    replaces: "Reemplaza: {value}",
    keeps_date: "Mantiene su fecha {date} y agrega este evento como motivo.",
    keeps_date_replaces: "Mantiene su fecha {date}. Reemplaza el motivo: {value}",
    uses_event_date: "El elemento aún no tiene fecha, toma la fecha de este evento.",
    object_start_default: "Inicio del elemento",
    object_end_default: "Fin del elemento",
    commit_info: "Los cambios que subas serán visibles en todos los mapas que usan datos de OpenHistoricalMap.",
    changes: "Cambios ({count})",
    change: {
      create: "Creaste",
      modify: "Modificaste",
      delete: "Eliminaste",
      event: "Evento"
    },
    fields: {
      name: "Nombre",
      event: "Tipo de evento",
      start_date: "Fecha de inicio",
      end_date: "Fecha de fin",
      wikidata: "Wikidata",
      description: "Descripción",
      source: "Fuentes",
      changeset_comment: "Comentario del conjunto de cambios"
    },
    placeholders: {
      name: "Nombre del evento",
      event: "fire, flood, battle, founding…",
      wikidata: "Q12345",
      description: "Texto corto sobre el evento",
      source: "Descripción",
      "source:name": "Nombre",
      "source:url": "https://example.com",
      "source:date": "Fecha en que se creó la fuente",
      changeset_comment: "Breve descripción de tus contribuciones (obligatorio)"
    },
    date: {
      month: "Mes",
      day: "Día",
      year: "Año",
      era: "Era"
    },
    help: {
      preset: "Un evento es una relación con type=event. Este elemento es uno de sus miembros. Inicio y Fin en la lista vienen de los tags start_event y end_event del elemento.",
      name: "Nombre del evento, se guarda como name=*. Usa el nombre común, ej. Gran incendio de Seattle.",
      event: "Tipo de evento, se guarda como event=*. Elige una sugerencia o escribe tu propio valor en minúsculas.",
      start_date: "Cuándo empezó el evento, se guarda como start_date=*.",
      end_date: "Cuándo terminó el evento, se guarda como end_date=*. Déjalo vacío si duró un solo día o no se sabe el fin.",
      wikidata: "Elemento de Wikidata del evento, se guarda como wikidata=*. Solo el número Q, ej. Q1534445.",
      description: "Texto corto sobre el evento, se guarda como description=*.",
      source: "De dónde viene esta información, se guarda como source=*, source:name=*, source:url=* y source:date=*.",
      object: "Cambia también start_date y start_event, o end_date y end_event, de este elemento.",
      changeset_comment: "Describe tu cambio para otros mapeadores. Se guarda como comment=* en el conjunto de cambios.",
      join_id: "Número de una relación de evento, por ejemplo de su página /relation/123. Este elemento se agrega como miembro."
    },
    info: {
      title: "¿Qué es un evento?",
      relations: "Un evento es una relación con type=event (por ejemplo event=fire), un nombre y fechas. Este elemento es uno de sus miembros.",
      object: "Inicio y Fin vienen de los tags start_event y end_event del propio elemento, que explican su start_date y end_date.",
      link: "Etiquetado de eventos en la wiki"
    },
    errors: {
      required: "Este campo es obligatorio.",
      invalid: "Usa minúsculas, números o _ (ej. fire).",
      invalid_date: "Revisa la fecha. El año es obligatorio.",
      before_start: "La fecha de fin es anterior a la de inicio.",
      not_event: "Esa relación no existe o no es un evento.",
      upload: "No se pudo guardar el evento: {message}"
    },
    types: {
      founding: "Fundación",
      construction: "Construcción",
      fire: "Incendio",
      flood: "Inundación",
      battle: "Batalla",
      sack: "Saqueo",
      destruction: "Destrucción",
      restoration: "Restauración",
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
