// The written guide on each simulation page. Figures in the text are tokens
// filled from the model's own default run, so a worked example can never
// disagree with the simulation above it:
//   {call}       the result metric with id "call"
//   {abs.loss}   the same without its minus sign
//   {in.sigma}   the default value of the input "sigma"
// A blank line starts a new paragraph.

export interface Guide {
  idea: string;
  how: string;
  example: string;
  practice: string;
  mistakes: string[];
}
