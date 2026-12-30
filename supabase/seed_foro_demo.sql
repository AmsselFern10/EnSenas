-- Seed demostrativo e idempotente del Foro de EnSeñas (5 hilos reales + 14 respuestas + votos)
-- Usa los 3 perfiles existentes en auth.users / public.perfiles.
-- Solo tono natural nicaragüense y terminología respetuosa del LSN y la comunidad Sorda.

INSERT INTO public.hilos_foro (id, usuario_id, titulo, cuerpo, etiqueta, estado, created_at, updated_at)
VALUES
  (
    '70000000-0000-4000-8000-000000000001',
    'd470363d-8568-4afc-9fc1-0b30970d7f44',
    '¿La letra Ñ en LSN lleva movimiento o es igual que la N?',
    'Hola a todos. Estoy practicando el alfabeto dactilológico en la app y cuando llego a la Ñ me confundo un poco porque siento que la pongo igual que la N. ¿Alguien me explica cómo se diferencian en LSN para que no me equivoque al deletrear mi apellido?',
    'DUDAS_SENAS',
    'ACTIVO',
    now() - interval '2 days 4 hours',
    now() - interval '2 days 4 hours'
  ),
  (
    '70000000-0000-4000-8000-000000000002',
    '9008b170-0398-4a44-b784-1bb85f6e66f1',
    'Tips para que la cámara reconozca mejor las señas con poca luz',
    'Estuve probando la práctica con cámara en la noche y al inicio me costaba que detectara bien la mano. Cambiando el ángulo y buscando una pared clara mejoró bastante. Comparto qué me funcionó y abro el hilo por si tienen otros consejos.',
    'CONSEJOS',
    'ACTIVO',
    now() - interval '1 day 19 hours',
    now() - interval '1 day 19 hours'
  ),
  (
    '70000000-0000-4000-8000-000000000003',
    'cdb089b1-6373-4fc6-b256-4097559e0244',
    '¿Saben dónde inscribirse en cursos presenciales de LSN en Managua o Carazo?',
    'Ya llevo unas semanas aprendiendo con el Diccionario y quiero dar el salto a un curso presencial con docentes de la comunidad Sorda. ¿Recomiendan algún lugar en Managua o por el lado de Jinotepe/Carazo para averiguar horarios y requisitos?',
    'COMUNIDAD',
    'ACTIVO',
    now() - interval '1 day 6 hours',
    now() - interval '1 day 6 hours'
  ),
  (
    '70000000-0000-4000-8000-000000000004',
    'd470363d-8568-4afc-9fc1-0b30970d7f44',
    'Primera vez saludando en LSN a un cliente Sordo en mi trabajo',
    'Hoy llegó una persona Sorda a la tienda donde trabajo y me animé a saludarlo con BUENOS DÍAS y darle las GRACIAS en LSN. Al principio estaba nervioso por hacerlo mal, pero me sonrió y nos entendimos mucho mejor manteniendo contacto visual.',
    'EXPERIENCIAS',
    'ACTIVO',
    now() - interval '14 hours',
    now() - interval '14 hours'
  ),
  (
    '70000000-0000-4000-8000-000000000005',
    'cdb089b1-6373-4fc6-b256-4097559e0244',
    '¿Por qué algunos videos de internet hacen las letras diferente al Diccionario?',
    'Me puse a buscar más práctica en redes sociales y noté que varias letras se ven distintas a las del Diccionario de EnSeñas. ¿Es por diferencias entre ciudades o son señas de otros países?',
    'DUDAS_SENAS',
    'ACTIVO',
    now() - interval '5 hours',
    now() - interval '5 hours'
  )
ON CONFLICT (id) DO NOTHING;

-- Comentarios principales (nivel 1)
INSERT INTO public.comentarios_foro (id, hilo_id, comentario_padre_id, usuario_id, contenido, estado, created_at, updated_at)
VALUES
  -- Hilo 1 (DUDAS_SENAS: Ñ vs N)
  (
    '71000000-0000-4000-8000-000000000001',
    '70000000-0000-4000-8000-000000000001',
    NULL,
    '9008b170-0398-4a44-b784-1bb85f6e66f1',
    'Sí llevan diferencia: la LETRA N es estática, mientras que la LETRA ENE (Ñ) es dinámica y parte de la misma forma de mano pero con un movimiento corto para marcar la virgulilla. En el Diccionario puedes abrir ambas fichas seguidas para comparar el trazo.',
    'ACTIVO',
    now() - interval '2 days 2 hours',
    now() - interval '2 days 2 hours'
  ),
  (
    '71000000-0000-4000-8000-000000000002',
    '70000000-0000-4000-8000-000000000001',
    NULL,
    'cdb089b1-6373-4fc6-b256-4097559e0244',
    'A mí también me pasaba lo mismo al deletrear "niño". Lo que me ayudó fue practicar primero lento sin apuro frente al espejo y revisar si el dedo pulgar quedaba bien acomodado.',
    'ACTIVO',
    now() - interval '1 day 22 hours',
    now() - interval '1 day 22 hours'
  ),

  -- Hilo 2 (CONSEJOS: Cámara y luz)
  (
    '71000000-0000-4000-8000-000000000004',
    '70000000-0000-4000-8000-000000000002',
    NULL,
    'd470363d-8568-4afc-9fc1-0b30970d7f44',
    'Gran dato lo de la pared lisa. Yo agregaria no sentarse con la ventana detrás porque la contraluz oscurece la palma y la cámara pierde los puntos de los dedos.',
    'ACTIVO',
    now() - interval '1 day 16 hours',
    now() - interval '1 day 16 hours'
  ),
  (
    '71000000-0000-4000-8000-000000000005',
    '70000000-0000-4000-8000-000000000002',
    NULL,
    'cdb089b1-6373-4fc6-b256-4097559e0244',
    'Apoyar el teléfono a la altura del pecho en un vaso o base también ayuda un montón para que la mano no se salga del encuadre cuando la seña lleva movimiento.',
    'ACTIVO',
    now() - interval '1 day 12 hours',
    now() - interval '1 day 12 hours'
  ),

  -- Hilo 3 (COMUNIDAD: Cursos presenciales)
  (
    '71000000-0000-4000-8000-000000000007',
    '70000000-0000-4000-8000-000000000003',
    NULL,
    '9008b170-0398-4a44-b784-1bb85f6e66f1',
    'En Managua puedes consultar en ANSNIC (Asociación Nacional de Sordos de Nicaragua), que suele abrir niveles básicos de LSN con docentes Sordos. En la pestaña Mapa y directorio de esta misma sección tienes la ubicación y teléfonos registrados.',
    'ACTIVO',
    now() - interval '1 day 3 hours',
    now() - interval '1 day 3 hours'
  ),
  (
    '71000000-0000-4000-8000-000000000008',
    '70000000-0000-4000-8000-000000000003',
    NULL,
    'd470363d-8568-4afc-9fc1-0b30970d7f44',
    'En Carazo vale la pena preguntar en el Centro de Educación Especial de Jinotepe si tienen grupos o talleres para familias y comunidad. Siempre confirmen primero los horarios antes de ir.',
    'ACTIVO',
    now() - interval '22 hours',
    now() - interval '22 hours'
  ),

  -- Hilo 4 (EXPERIENCIAS: Primer saludo)
  (
    '71000000-0000-4000-8000-000000000010',
    '70000000-0000-4000-8000-000000000004',
    NULL,
    '9008b170-0398-4a44-b784-1bb85f6e66f1',
    '¡Qué buena experiencia! Justo eso hace una diferencia enorme: intentar comunicarse con respeto, mirar a los ojos y no taparse la boca si también se apoya con escritura corta en papel o teléfono.',
    'ACTIVO',
    now() - interval '11 hours',
    now() - interval '11 hours'
  ),
  (
    '71000000-0000-4000-8000-000000000011',
    '70000000-0000-4000-8000-000000000004',
    NULL,
    'cdb089b1-6373-4fc6-b256-4097559e0244',
    'Me anima leer esto porque yo todavía me pongo tímida al practicar. Qué bonito ver que la gente valora el esfuerzo cuando se hace con respeto.',
    'ACTIVO',
    now() - interval '9 hours',
    now() - interval '9 hours'
  ),

  -- Hilo 5 (DUDAS_SENAS: Diferencia videos internet vs LSN)
  (
    '71000000-0000-4000-8000-000000000013',
    '70000000-0000-4000-8000-000000000005',
    NULL,
    '9008b170-0398-4a44-b784-1bb85f6e66f1',
    'No existe una lengua de señas universal. Muchos videos virales están en ASL (Estados Unidos), LSM (México) o LSE (España), por eso las letras y palabras cambian bastante frente al Lenguaje de Señas Nicaragüense (LSN).',
    'ACTIVO',
    now() - interval '3 hours',
    now() - interval '3 hours'
  )
ON CONFLICT (id) DO NOTHING;

-- Respuestas anidadas (nivel 2)
INSERT INTO public.comentarios_foro (id, hilo_id, comentario_padre_id, usuario_id, contenido, estado, created_at, updated_at)
VALUES
  (
    '71000000-0000-4000-8000-000000000003',
    '70000000-0000-4000-8000-000000000001',
    '71000000-0000-4000-8000-000000000001',
    'd470363d-8568-4afc-9fc1-0b30970d7f44',
    '¡Gracias! Ya comparé ambas fichas y ahora sí veo clarito el movimiento de la Ñ. Mucho más fácil recordarlo así.',
    'ACTIVO',
    now() - interval '1 day 20 hours',
    now() - interval '1 day 20 hours'
  ),
  (
    '71000000-0000-4000-8000-000000000006',
    '70000000-0000-4000-8000-000000000002',
    '71000000-0000-4000-8000-000000000004',
    '9008b170-0398-4a44-b784-1bb85f6e66f1',
    'Totalmente, la luz de frente hace toda la diferencia. Con una lámpara suave frente a la cara ya reconoce fluido.',
    'ACTIVO',
    now() - interval '1 day 14 hours',
    now() - interval '1 day 14 hours'
  ),
  (
    '71000000-0000-4000-8000-000000000009',
    '70000000-0000-4000-8000-000000000003',
    '71000000-0000-4000-8000-000000000007',
    'cdb089b1-6373-4fc6-b256-4097559e0244',
    'Buenísimo, ahorita mismo reviso el Mapa para anotar la dirección y llamar esta semana. Gracias por la recomendación.',
    'ACTIVO',
    now() - interval '20 hours',
    now() - interval '20 hours'
  ),
  (
    '71000000-0000-4000-8000-000000000012',
    '70000000-0000-4000-8000-000000000004',
    '71000000-0000-4000-8000-000000000011',
    'd470363d-8568-4afc-9fc1-0b30970d7f44',
    '¡Anímate! Con un HOLA o GRACIAS bien hechos ya se rompe el hielo.',
    'ACTIVO',
    now() - interval '8 hours',
    now() - interval '8 hours'
  ),
  (
    '71000000-0000-4000-8000-000000000014',
    '70000000-0000-4000-8000-000000000005',
    '71000000-0000-4000-8000-000000000013',
    'cdb089b1-6373-4fc6-b256-4097559e0244',
    'Con razón me confundía con unos videos de TikTok. Mejor me quedo practicando con fuentes de LSN de Nicaragua para no mezclarlas.',
    'ACTIVO',
    now() - interval '2 hours',
    now() - interval '2 hours'
  )
ON CONFLICT (id) DO NOTHING;

-- Votos de ejemplo (trg_sync_votos actualiza votos_count automáticamente)
INSERT INTO public.votos_foro (usuario_id, hilo_id, comentario_id, tipo_voto)
VALUES
  ('9008b170-0398-4a44-b784-1bb85f6e66f1', '70000000-0000-4000-8000-000000000001', NULL, 'UP'),
  ('cdb089b1-6373-4fc6-b256-4097559e0244', '70000000-0000-4000-8000-000000000001', NULL, 'UP'),
  ('d470363d-8568-4afc-9fc1-0b30970d7f44', '70000000-0000-4000-8000-000000000002', NULL, 'UP'),
  ('cdb089b1-6373-4fc6-b256-4097559e0244', '70000000-0000-4000-8000-000000000002', NULL, 'UP'),
  ('9008b170-0398-4a44-b784-1bb85f6e66f1', '70000000-0000-4000-8000-000000000002', NULL, 'UP'),
  ('9008b170-0398-4a44-b784-1bb85f6e66f1', '70000000-0000-4000-8000-000000000003', NULL, 'UP'),
  ('d470363d-8568-4afc-9fc1-0b30970d7f44', '70000000-0000-4000-8000-000000000003', NULL, 'UP'),
  ('9008b170-0398-4a44-b784-1bb85f6e66f1', '70000000-0000-4000-8000-000000000004', NULL, 'UP'),
  ('cdb089b1-6373-4fc6-b256-4097559e0244', '70000000-0000-4000-8000-000000000004', NULL, 'UP'),
  ('9008b170-0398-4a44-b784-1bb85f6e66f1', '70000000-0000-4000-8000-000000000005', NULL, 'UP'),
  ('d470363d-8568-4afc-9fc1-0b30970d7f44', NULL, '71000000-0000-4000-8000-000000000001', 'UP'),
  ('cdb089b1-6373-4fc6-b256-4000-8000-000000000004', NULL, '71000000-0000-4000-8000-000000000001', 'UP'),
  ('9008b170-0398-4a44-b784-1bb85f6e66f1', NULL, '71000000-0000-4000-8000-000000000004', 'UP'),
  ('d470363d-8568-4afc-9fc1-0b30970d7f44', NULL, '71000000-0000-4000-8000-000000000007', 'UP'),
  ('cdb089b1-6373-4fc6-b256-4097559e0244', NULL, '71000000-0000-4000-8000-000000000007', 'UP'),
  ('d470363d-8568-4afc-9fc1-0b30970d7f44', NULL, '71000000-0000-4000-8000-000000000010', 'UP'),
  ('cdb089b1-6373-4fc6-b256-4097559e0244', NULL, '71000000-0000-4000-8000-000000000013', 'UP')
ON CONFLICT DO NOTHING;
