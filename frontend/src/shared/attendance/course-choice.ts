/** A section as a whole, or one subject of it, for the lists people choose from. */
export interface CourseChoice {
  value: string;
  label: string;
  sectionId: string;
  /** Left out for the attendance of the whole school day. */
  subjectId?: string;
}
