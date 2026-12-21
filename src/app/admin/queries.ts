/** Interrogazioni da incollare in dati.camera.it/sparql quando si vogliono caricare i dati a mano. */
import { LEGISLATURE } from '../../core/types.ts';

const PREFIXES = `PREFIX ocd: <http://dati.camera.it/ocd/>
PREFIX dc: <http://purl.org/dc/elements/1.1/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
`;
const LEG = `<http://dati.camera.it/ocd/legislatura.rdf/repubblica_${LEGISLATURE}>`;

export const REGISTRY_QUERY = `${PREFIXES}SELECT DISTINCT ?persona ?cognome ?nome ?genere ?collegio ?nomeGruppo
WHERE {
  ?persona ocd:rif_mandatoCamera ?mandato; a foaf:Person.
  ?d a ocd:deputato; ocd:aderisce ?aderisce;
     ocd:rif_leg ${LEG};
     ocd:rif_mandatoCamera ?mandato.
  ?d foaf:surname ?cognome; foaf:gender ?genere; foaf:firstName ?nome.
  ?mandato ocd:rif_elezione ?elezione.
  MINUS { ?mandato ocd:endDate ?fineMandato. }
  ?elezione dc:coverage ?collegio.
  ?aderisce ocd:rif_gruppoParlamentare ?gruppo.
  ?gruppo dc:title ?nomeGruppo.
  MINUS { ?aderisce ocd:endDate ?fineAdesione }
}`;

export const ORGANS_QUERY = `${PREFIXES}SELECT DISTINCT ?persona ?commissione
WHERE {
  ?persona ocd:rif_mandatoCamera ?mandato; a foaf:Person.
  ?d a ocd:deputato; ocd:rif_leg ${LEG};
     ocd:rif_mandatoCamera ?mandato;
     ocd:membro ?membro.
  MINUS { ?mandato ocd:endDate ?fineMandato. }
  ?membro ocd:rif_organo ?organo.
  ?organo dc:title ?commissione.
  MINUS { ?membro ocd:endDate ?fineMembership }
}`;
