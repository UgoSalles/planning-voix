// Prénoms courants en France, liste générale. Elle sert à bien écrire un prénom ajouté à la voix
// et à savoir si un mot entendu est un autre vrai prénom. Aucun lien avec les enfants gardés.

import { ecartSonore } from './son';
import { sansAccent, son } from './texte';

const PRENOMS = `
Aaron Abel Adam Adrien Adèle Agathe Agnès Alba Albane Alessio Alex Alexandra Alexandre Alexia Alexis Alice Alicia Alix Aliya Aliénor Alma
Aloïs Alya Alyssa Amandine Amaury Ambre Ambroise Amina Amine Amir Amélia Amélie Ana Anatole Anaé Anaël Anaïs Andréa Ange Angelina Angelo
Angèle Anissa Anna Annabelle Anne Antoine Antonin Apolline Archibald Aria Ariane Ariel Aristide Armand Arsène Arthur Arya Assia Assya Astrid
Athénaïs Aubin Aude Audrey Augustin Augustine Aurore Aurèle Aurélien Ava Avril Axel Axelle Aya Ayden Aylan Aymen Ayoub Aïcha Aïden Baptiste
Barthélémy Basile Bastien Benjamin Bertille Bianca Billie Blanche Brune Bruno Bryan Bérénice Camille Camélia Candice Capucine Carla Carmen
Caroline Cassandra Cassandre Castille Catherine Charles Charlie Charlotte Charly Charlène Chloé Chléa Christophe Claire Clara Clarisse
Clothilde Clovis Cléa Clémence Clément Clémentine Cléo Colette Colin Coline Constance Constant Constantin Coralie Corentin Cyprien Cyril
Cécile Cédric Céleste Célestin Célestine Célia Céline Côme Daniel Daphné Dario David Delphine Denis Diane Diego Dimitri Djibril Dorian Dylan
Eden Edgar Elie Elio Eliott Ella Ellie Elliot Elsa Elyna Emily Emma Emmanuel Emmy Enzo Eric Ernest Erwan Esteban Estelle Esther Ethan Eugène
Eulalie Eva Evan Eve Ewen Ezio Fabien Fanny Fantine Farah Fatima Fatou Faustine Ferdinand Flavie Flavio Fleur Flora Florent Florian Florine
France François Frédéric Félicie Félix Gabin Gabriel Gabriela Gabrielle Gaspard Gaston Gauthier Gauvain Gaël Gaëlle Geoffrey Georges Gianni
Giulia Grégoire Guillaume Gustave Hana Hanaé Hanna Hannah Haroun Hector Henri Hippolyte Honoré Hortense Hugo Hélio Héloïse Hélène Ibrahim
Idris Ilan Ilian Iliana Ilyan Ilyana Ilyes Ilyès Imane Imran Inaya Inès Iris Irène Isaac Isabelle Isaure Ismaël Israa Issa Ivy Jacques Jade
James Jasmine Jason Jassim Jayden Jean Jeanne Jimmy Joachim Joan Joanna Joanne Joseph Joshua Joséphine Joy Joyce Jude Judith Jules Julia
Julian Juliana Julie Julien Juliette June Justin Justine Jérémie Jérémy Karim Kayla Kaïs Kelya Kenza Kenzo Khadija Kiara Killian Kim Klara
Kyan Kylian Kévin Laetitia Lana Lancelot Lara Laura Laure Laurent Laurine Lauryn Laya Layana Lena Lenny Leyna Leïla Lia Liam Liana Lila
Lilas Lili Lilia Lilian Liliana Lilly Lilou Lily Lina Line Lino Lisa Lise Lison Liv Livia Livio Loan Loane Logan Lohan Lola Lorenzo Lou
Louane Louanne Louca Loucas Louis Louisa Louise Louison Louka Loup Loïc Loïs Luca Lucas Luce Lucie Lucien Lucile Lucy Ludivine Ludovic Luna
Lya Lyam Lyana Lydia Lyla Lylia Lyna Lyne Léa Léana Léandre Léandro Léna Lény Léo Léon Léonard Léonie Léonore Léopold Madeleine Mahé
Malia Malik Malo Malone Mamadou Manel Manon Marc Marceau Marcel Margaux Margot Marguerite Maria Mariam Marie Marilou Marin Marina Marine
Marion Marius Marley Martin Martine Marvin Marwa Marwan Maryam Mateo Matheo Mathias Mathieu Mathilde Mathis Mathys Mathéo Matilda Matis
Matisse Matteo Matthias Matthieu Mattia Mattéo Matéo Maud Max Maxence Maxime Maximilien Maya Mayline Maylis Mayssa Maël Maëlie Maëline
Maëlle Maëlys Maëva Maïa Maïssa Maïwenn Mehdi Melvin Mia Michel Mickaël Mila Milan Milla Milo Mina Mira Mohamed Mona Morgane Moussa Moïse
Mya Myla Myriam Mélanie Mélia Mélina Mélissa Mélodie Nabil Nadia Nahel Nahil Naomi Nassim Nathan Nathaël Nawel Naël Naëlle Naïa Naïm Naïs
Nelly Nelson Neïla Nicolas Nils Nina Nino Noa Noah Noam Noan Nohan Nolan Nolhan Noor Nora Norah Nour Noé Noélie Noémie Nélia Octave Océane
Odette Olivia Olivier Olympe Omar Ophélie Orlane Orphée Oscar Othman Owen Pablo Paola Pascal Patrick Paul Paula Paulin Pauline Perle
Philippe Philomène Pia Pierre Pio Prune Pénélope Pétronille Quentin Rachel Rafaël Raphaël Raphaëlle Rayan Rayane Rebecca Renaud Ritej Robin
Rodrigue Romain Romane Romaric Romy Roméo Rosa Rosalie Rose Roxane Ruben Rudy Rémi Rémy Sacha Safa Safia Salma Salomé Sam Samantha Sami
Samuel Samy Sandra Sara Sarah Sasha Selma Serena Sienna Simon Simone Siméon Sirine Sixtine Soan Sofia Solal Soline Solène Sophia Sophie
Soren Souleymane Stanislas Stella Stéphane Suzanne Suzie Swan Sybille Sylvain Séléna Séraphin Séraphine Tess Thaïs Thiago Thibault Thibaut
Thomas Théa Théo Théodore Tia Tiago Tiana Tilio Tim Timothé Timothée Timéo Tino Titouan Tobias Tom Tristan Ugo Ulysse Vadim Valentin
Valentina Valentine Valère Valéria Vanessa Victoire Victor Victoria Vincent Violette Virgile Vivien Wassim Wendy William Willow Xavier
Yacine Yanis Yann Yannis Yasmine Yassine Yaël Yoann Yohan Youcef Younes Youssef Yuna Yvan Yvann Zacharie Zack Zakaria Zayn Zeyneb Zia Zineb
Zoé Zélie Ève Édouard Élia Élias Élie Élio Éliott Élisa Élisabeth Élise Éloane Éloi Éloïse Élya Élyne Éléna Éléonore Émeline Émile Émilie
Émilien Énora Étienne Éva
`.trim().split(/\s+/);

const parEcriture = new Map(PRENOMS.map((p) => [sansAccent(p), p]));

/** « leo » devient « Léo ». Rend undefined si ce n'est pas un prénom courant. */
export const prenomCourant = (mot: string) => parEcriture.get(sansAccent(mot));

/** Le prénom courant que la dictée a sans doute voulu écrire : « titoine » pour « Titouan », « à Pauline » pour « Apolline ». */
export function prenomEntendu(entendu: string, ecartMax: number): string | undefined {
  const cle = son(entendu);
  let meilleur: { prenom: string; ecart: number } | undefined;
  for (const prenom of PRENOMS) {
    const ecart = ecartSonore(cle, son(prenom));
    if (ecart <= ecartMax && (!meilleur || ecart < meilleur.ecart)) meilleur = { prenom, ecart };
  }
  return meilleur?.prenom;
}
