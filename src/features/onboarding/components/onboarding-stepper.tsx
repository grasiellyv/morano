type Step = 1 | 2 | 3 | 4;

export function OnboardingStepper({ step }: { step: Step }) {
  return (
    <div
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={4}
      aria-valuenow={step}
      aria-valuetext={`Passo ${step} de 4`}
      aria-label={`Passo ${step} de 4`}
      className="ob-stepper"
    >
      {[0, 1, 2, 3].map((i) => (
        <i
          key={i}
          data-s={i < step - 1 ? "done" : i === step - 1 ? "now" : "todo"}
        />
      ))}
    </div>
  );
}
