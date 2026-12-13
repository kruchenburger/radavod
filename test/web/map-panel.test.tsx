import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { LanguageProvider } from "../../web/app/language";
import { MapPanel } from "../../web/maps/map-panel";

vi.mock("../../web/maps/tiles", () => ({
  default: ({ style }: { style: string }) => <output>{style}</output>,
}));

function open(config: object) {
  localStorage.setItem("radavod.language", "en");
  const fetch = vi.fn(async () => Response.json(config));
  vi.stubGlobal("fetch", fetch);
  render(
    <MantineProvider>
      <QueryClientProvider client={new QueryClient()}>
        <LanguageProvider>
          <MapPanel points={[]} />
        </LanguageProvider>
      </QueryClientProvider>
    </MantineProvider>,
  );
  return fetch;
}

it("discloses the configured host before mounting the map and unmounts on close", async () => {
  const style = "https://tiles.example/style";
  const fetch = open({ sample: false, mapStyle: style });
  expect(await screen.findByText(/tiles.example and its providers/)).toBeTruthy();
  expect(fetch.mock.calls).toHaveLength(1);
  expect(screen.queryByText(style)).toBeNull();
  fireEvent.click(screen.getByText("Open map"));
  expect(await screen.findByText(style)).toBeTruthy();
  fireEvent.click(screen.getByText("Close map"));
  expect(screen.queryByText(style)).toBeNull();
});

it("never falls back to public tiles when disabled", async () => {
  open({ sample: false, mapStyle: null });
  expect(await screen.findByText(/Maps are off/)).toBeTruthy();
  expect(screen.queryByText("Open map")).toBeNull();
});
