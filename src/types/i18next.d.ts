import "i18next";

declare module "i18next" {
	interface CustomTypeOptions {
		// i18next 27 turned this on by default; our translate helpers take plain
		// (key, options) functions, so keep the v26 typing
		strictInterpolationChecks: false;
	}
}
