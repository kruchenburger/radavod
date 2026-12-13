import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Moving } from "../../web/tree/moving";

it("keeps a wider row inside the page as it moves from an indent to the centre", () => {
  const animate = vi.fn(() => ({ cancel: () => {} }));
  const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "animate");
  Object.defineProperty(HTMLElement.prototype, "animate", { configurable: true, value: animate });
  try {
    const row = (centre: string, left: number, top: number) => (
      <Moving centre={centre} onArrive={() => {}}>
        <div
          data-key="same"
          ref={(element) => {
            if (!element) return;

            element.getBoundingClientRect = () => new DOMRect(left, top, 344 - left, 48);
          }}
        />
      </Moving>
    );
    const view = render(row("one", 54, 100));
    view.rerender(row("two", 16, 50));
    expect(animate).toHaveBeenCalledWith({ translate: ["0px 50px", "0px 0px"] }, expect.anything());
  } finally {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, "animate", descriptor);
    else Reflect.deleteProperty(HTMLElement.prototype, "animate");
  }
});
