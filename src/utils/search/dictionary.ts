/**
 * Diccionario de conceptos del catálogo de Mundo Medic's.
 *
 * Cada concepto agrupa los términos equivalentes que un cliente puede escribir
 * (sinónimos, abreviaturas, errores frecuentes, nombres alternativos de la
 * carrera o de la prenda). El motor los usa como EXPANSIÓN de la consulta:
 * nunca inventan productos, solo ayudan a encontrar los que ya existen.
 */

export type ConceptKind = 'carrera' | 'prenda' | 'universidad' | 'instituto' | 'publico' | 'color';

export interface Concept {
  id: string;
  kind: ConceptKind;
  /** Etiqueta legible para sugerencias ("Psicología"). */
  label: string;
  /** Términos equivalentes, en texto normalizado (sin tildes, minúsculas). */
  terms: string[];
  /**
   * Concepto genérico: "uniforme", "scrubs", "ropa médica" describen cualquier
   * prenda del catálogo, no una prenda concreta. Solo estos pueden coincidir
   * con un producto por su categoría aunque el nombre no use el término.
   */
  generic?: boolean;
}

export const CONCEPTS: Concept[] = [
  /* ── Carreras y especialidades ─────────────────────────────────────── */
  {
    id: 'carrera:psicologia',
    kind: 'carrera',
    label: 'Psicología',
    terms: ['psicologia', 'psicologo', 'psicologa', 'psicologic', 'psicologia clinica', 'psicologia educativa'],
  },
  {
    id: 'carrera:enfermeria',
    kind: 'carrera',
    label: 'Enfermería',
    terms: ['enfermeria', 'enfermero', 'enfermera', 'enfermeria tecnica', 'licenciada en enfermeria', 'licenciado en enfermeria'],
  },
  {
    id: 'carrera:medicina',
    kind: 'carrera',
    label: 'Medicina',
    terms: ['medicina', 'medico', 'medica', 'medicina humana', 'estudiante de medicina', 'interno de medicina', 'interna de medicina'],
  },
  {
    id: 'carrera:obstetricia',
    kind: 'carrera',
    label: 'Obstetricia',
    terms: ['obstetricia', 'obstetra', 'obstetrica', 'obstetricia y puericultura'],
  },
  {
    id: 'carrera:nutricion',
    kind: 'carrera',
    label: 'Nutrición',
    terms: ['nutricion', 'nutricionista', 'nutricion y dietetica', 'dietetica', 'dietista', 'nutricional'],
  },
  {
    id: 'carrera:farmacia',
    kind: 'carrera',
    label: 'Farmacia y Bioquímica',
    terms: ['farmacia', 'bioquimica', 'farmacia y bioquimica', 'farmaceutico', 'farmaceutica', 'quimico farmaceutico', 'qfb'],
  },
  {
    id: 'carrera:terapia-fisica',
    kind: 'carrera',
    label: 'Terapia Física',
    terms: ['terapia fisica', 'terapia', 'fisioterapia', 'fisioterapeuta', 'terapeuta fisico', 'terapeuta fisica', 'kinesiologia', 'rehabilitacion fisica'],
  },
  {
    id: 'carrera:odontologia',
    kind: 'carrera',
    label: 'Odontología',
    terms: ['odontologia', 'odontologo', 'odontologa', 'cirujano dentista', 'dentista'],
  },
  {
    id: 'carrera:tecnologia-medica',
    kind: 'carrera',
    label: 'Tecnología Médica',
    terms: ['tecnologia medica', 'laboratorio clinico', 'anatomia patologica', 'tecnologo medico', 'tecnologa medica'],
  },
  {
    id: 'carrera:educacion',
    kind: 'carrera',
    label: 'Educación',
    terms: ['educacion inicial', 'educacion primaria', 'inicial', 'primaria', 'docente', 'profesora', 'profesor'],
  },
  {
    id: 'carrera:guardapolvo',
    kind: 'carrera',
    label: 'Guardapolvo Industrial',
    terms: ['guardapolvo', 'guardapolvo industrial', 'industrial'],
  },

  /* ── Prendas médicas ───────────────────────────────────────────────── */
  {
    id: 'prenda:chaqueta',
    kind: 'prenda',
    label: 'Chaqueta médica',
    terms: ['chaqueta', 'chaqueta medica', 'chaqueta clinica', 'casaca', 'casaca medica', 'casaca clinica', 'chaketa', 'chaqueta de laboratorio', 'pullover'],
  },
  {
    id: 'prenda:generica',
    kind: 'prenda',
    label: 'Uniforme médico',
    generic: true,
    terms: ['scrub', 'scrubs', 'uniforme medico', 'uniformes medicos', 'uniforme clinico', 'uniformes clinicos', 'uniforme sanitario', 'uniformes sanitarios', 'ropa medica', 'ropa profesional', 'uniforme universitario', 'uniformes universitarios', 'ropa universitaria', 'uniforme de instituto', 'uniformes de instituto', 'uniforme instituto', 'uniforme', 'uniformes', 'pijama quirurgica', 'pijamas quirurgicas', 'pijama', 'pijamas', 'conjunto medico', 'conjunto clinico'],
  },
  {
    id: 'prenda:bata',
    kind: 'prenda',
    label: 'Bata médica',
    terms: ['bata', 'batas', 'bata medica', 'batas medicas', 'bata de laboratorio', 'mandil', 'mandiles', 'delantal'],
  },
  {
    id: 'prenda:buzo',
    kind: 'prenda',
    label: 'Buzo médico',
    terms: ['buzo', 'buzos', 'buzo medico', 'buzo clinico', 'jersey', 'chompa', 'casaca de abrigo'],
  },
  {
    id: 'prenda:pantalon',
    kind: 'prenda',
    label: 'Pantalón médico',
    terms: ['pantalon', 'pantalones', 'pantalon medico', 'pantalon clinico', 'jogger', 'jogger medico'],
  },

  /* ── Universidades ─────────────────────────────────────────────────── */
  {
    id: 'universidad:utp',
    kind: 'universidad',
    label: 'UTP',
    terms: ['utp', 'universidad tecnologica del peru', 'tecnologica del peru', 'universidad tecnologica'],
  },
  {
    id: 'universidad:ucv',
    kind: 'universidad',
    label: 'UCV',
    terms: ['ucv', 'universidad cesar vallejo', 'cesar vallejo', 'vallejo'],
  },
  {
    id: 'universidad:uss',
    kind: 'universidad',
    label: 'USS',
    terms: ['uss', 'universidad senor de sipan', 'senor de sipan', 'sipan'],
  },
  {
    id: 'universidad:usat',
    kind: 'universidad',
    label: 'USAT',
    terms: ['usat', 'universidad catolica santo toribio de mogrovejo', 'santo toribio de mogrovejo', 'santo toribio', 'mogrovejo'],
  },

  /* ── Institutos (carreras de salud) ────────────────────────────────── */
  {
    id: 'instituto:generico',
    kind: 'instituto',
    label: 'Instituto',
    generic: true,
    terms: ['instituto', 'institutos', 'instituto superior', 'instituto tecnico', 'instituto de salud', 'instituto superior tecnologico', 'iests', 'escuela tecnica', 'carrera tecnica', 'tecnico en enfermeria', 'tecnica en enfermeria'],
  },

  /* ── Público ───────────────────────────────────────────────────────── */
  {
    id: 'publico:mujer',
    kind: 'publico',
    label: 'Mujer',
    terms: ['mujer', 'dama', 'femenino', 'femenina', 'chica', 'senora', 'damas'],
  },
  {
    id: 'publico:hombre',
    kind: 'publico',
    label: 'Hombre',
    terms: ['hombre', 'varon', 'masculino', 'masculina', 'caballero', 'chico', 'varones', 'hombres'],
  },
  {
    id: 'publico:unisex',
    kind: 'publico',
    label: 'Unisex',
    terms: ['unisex', 'ambos', 'mixto'],
  },

  /* ── Colores ───────────────────────────────────────────────────────── */
  {
    id: 'color:blanco',
    kind: 'color',
    label: 'Blanco',
    terms: ['blanco', 'blanca', 'blancos', 'blancas', 'blanquisimo'],
  },
  {
    id: 'color:negro',
    kind: 'color',
    label: 'Negro',
    terms: ['negro', 'negra', 'negros', 'negras'],
  },
  {
    id: 'color:azul',
    kind: 'color',
    label: 'Azul',
    terms: ['azul', 'azules', 'azul rey', 'azul marino', 'azul metalico', 'azul acero', 'celeste'],
  },
  {
    id: 'color:crema',
    kind: 'color',
    label: 'Crema',
    terms: ['crema', 'beige', 'marfil', 'hueso'],
  },
  {
    id: 'color:guinda',
    kind: 'color',
    label: 'Guinda',
    terms: ['guinda', 'vino', 'burdeos', 'granate', 'marron', 'marrón', 'cafe'],
  },
  {
    id: 'color:turquesa',
    kind: 'color',
    label: 'Turquesa',
    terms: ['turquesa', 'verde', 'verde agua', 'menta'],
  },
  {
    id: 'color:rosa',
    kind: 'color',
    label: 'Rosa',
    terms: ['rosa', 'rosado', 'rosada', 'fucsia', 'lila', 'morado', 'violeta'],
  },
  {
    id: 'color:gris',
    kind: 'color',
    label: 'Gris',
    terms: ['gris', 'plomo', 'plateado'],
  },
];

/** Índice término normalizado → conceptos que lo contienen. */
const TERM_INDEX: Map<string, Concept[]> = (() => {
  const map = new Map<string, Concept[]>();
  for (const concept of CONCEPTS) {
    for (const term of concept.terms) {
      const list = map.get(term);
      if (list) list.push(concept);
      else map.set(term, [concept]);
    }
  }
  return map;
})();

/** Conceptos que contienen exactamente este término normalizado. */
export function conceptsForTerm(term: string): Concept[] {
  return TERM_INDEX.get(term) ?? [];
}

/** Busca conceptos cuyo label o algún término empiece por el prefijo dado. */
export function conceptsByPrefix(prefix: string): Concept[] {
  if (!prefix || prefix.length < 2) return [];
  const found = new Map<string, Concept>();
  for (const concept of CONCEPTS) {
    if (concept.label.toLowerCase().startsWith(prefix)) found.set(concept.id, concept);
    for (const term of concept.terms) {
      if (term.startsWith(prefix)) found.set(concept.id, concept);
    }
  }
  return [...found.values()];
}

/** Todos los términos de un concepto (incluido su label normalizado). */
export function conceptTerms(concept: Concept): string[] {
  return [concept.label.toLowerCase(), ...concept.terms];
}
