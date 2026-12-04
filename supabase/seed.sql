-- Semilla: catálogo verificado de la Línea 1 (26 estaciones operativas).
-- No incluye reportes ni usuarios ficticios.

insert into public.stations (slug, name, order_index, district, address, latitude, longitude, line, is_active)
values
  ('bayovar', 'Bayóvar', 1, 'San Juan de Lurigancho', 'Av. Fernando Wiese con Av. Héroes del Cenepa', -11.95983333, -76.98702778, 'L1', true),
  ('santa-rosa', 'Santa Rosa', 2, 'San Juan de Lurigancho', 'Av. Fernando Wiese con Av. Santa Rosa', -11.968279, -76.993475, 'L1', true),
  ('san-martin', 'San Martín', 3, 'San Juan de Lurigancho', 'Av. Fernando Wiese con Av. Canto Rey', -11.97463889, -77, 'L1', true),
  ('san-carlos', 'San Carlos', 4, 'San Juan de Lurigancho', 'Av. Próceres de la Independencia con Av. El Sol', -11.984798, -77.006693, 'L1', true),
  ('los-postes', 'Los Postes', 5, 'San Juan de Lurigancho', 'Av. Próceres de la Independencia con Av. Los Postes', -11.99627778, -77.00988889, 'L1', true),
  ('los-jardines', 'Los Jardines', 6, 'San Juan de Lurigancho', 'Av. Próceres de la Independencia con Av. Los Jardines', -12.006081, -77.005942, 'L1', true),
  ('piramide-del-sol', 'Pirámide del Sol', 7, 'San Juan de Lurigancho', 'Av. Próceres de la Independencia con Av. Pirámide del Sol', -12.018149, -77.002787, 'L1', true),
  ('caja-de-agua', 'Caja de Agua', 8, 'San Juan de Lurigancho', 'Av. Próceres de la Independencia con Ca. El Tumi', -12.027572, -77.011156, 'L1', true),
  ('presbitero-maestro', 'Presbítero Maestro', 9, 'Lima', 'Av. Ferrocarril con Ca. Rivera y Dávalos', -12.04178, -77.011735, 'L1', true),
  ('el-angel', 'El Ángel', 10, 'El Agustino', 'Av. Locumba con Av. El Ángel', -12.045893, -77.009911, 'L1', true),
  ('miguel-grau', 'Miguel Grau', 11, 'Lima', 'Av. Miguel Grau con Av. Nicolás Ayllón', -12.054242, -77.012795, 'L1', true),
  ('gamarra', 'Gamarra', 12, 'La Victoria', 'Av. Aviación con Jr. Hipólito Unanue', -12.065133, -77.012323, 'L1', true),
  ('nicolas-arriola', 'Nicolás Arriola', 13, 'La Victoria', 'Av. Aviación con Av. Nicolás Arriola', -12.075208, -77.011027, 'L1', true),
  ('la-cultura', 'La Cultura', 14, 'San Borja', 'Av. Aviación con Av. Javier Prado Este', -12.087207, -77.003868, 'L1', true),
  ('san-borja-sur', 'San Borja Sur', 15, 'San Borja', 'Av. Aviación con Av. San Borja Sur', -12.100961, -77.00167, 'L1', true),
  ('angamos', 'Angamos', 16, 'San Borja', 'Av. Aviación con Av. Angamos Este', -12.110863, -77.000276, 'L1', true),
  ('cabitos', 'Cabitos', 17, 'Santiago de Surco', 'Av. Aviación con Óvalo Higuereta', -12.127395, -77.00049, 'L1', true),
  ('ayacucho', 'Ayacucho', 18, 'Santiago de Surco', 'Av. Tomás Marsano con Av. Ayacucho', -12.134738, -76.996992, 'L1', true),
  ('jorge-chavez', 'Jorge Chávez', 19, 'Santiago de Surco', 'Av. Tomás Marsano con Av. Andrés Tinoco', -12.142479, -76.991113, 'L1', true),
  ('atocongo', 'Atocongo', 20, 'San Juan de Miraflores', 'Av. Los Héroes con Av. Antonio Cárdenas', -12.151284, -76.979722, 'L1', true),
  ('san-juan', 'San Juan', 21, 'San Juan de Miraflores', 'Av. Los Héroes con Av. César Canevaro', -12.156407, -76.965836, 'L1', true),
  ('maria-auxiliadora', 'María Auxiliadora', 22, 'Villa María del Triunfo / San Juan de Miraflores', 'Av. Pachacútec con Jr. Angamos', -12.161106, -76.956437, 'L1', true),
  ('villa-maria', 'Villa María', 23, 'Villa María del Triunfo', 'Av. Pachacútec con Av. Santa Rosa', -12.169329, -76.950515, 'L1', true),
  ('pumacahua', 'Pumacahua', 24, 'Villa María del Triunfo', 'Av. La Unión con Ca. Capitán Elías Aguirre', -12.18227778, -76.94691667, 'L1', true),
  ('parque-industrial', 'Parque Industrial', 25, 'Villa El Salvador', 'Av. Separadora Industrial con Av. El Sol', -12.196553, -76.939615, 'L1', true),
  ('villa-el-salvador', 'Villa El Salvador', 26, 'Villa El Salvador', 'Av. Separadora Industrial con Av. Velasco Alvarado', -12.207291, -76.933478, 'L1', true)
on conflict (slug) do nothing;

insert into public.station_chats (station_id)
select id from public.stations
on conflict (station_id) do nothing;
